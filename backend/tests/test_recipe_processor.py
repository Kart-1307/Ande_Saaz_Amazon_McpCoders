"""Unit tests for backend/recipe_processor (schemas, anti-hallucination audit, and Lambda handler)."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

ROOT = Path(__file__).resolve().parents[2]
PROC_DIR = ROOT / "backend" / "recipe_processor"
if str(PROC_DIR) not in sys.path:
    sys.path.insert(0, str(PROC_DIR))

from _boto_stub import ensure_boto_available

ensure_boto_available()

from agent import (  # noqa: E402
    audit_recipe_deterministically,
    extract_recipe_with_strands,
    merge_clarification_with_strands,
)
from schemas import CulturalExpression, Ingredient, RecipeStep, StructuredRecipe  # noqa: E402
import handler  # noqa: E402


def _build_carrot_halwa_structured() -> StructuredRecipe:
    return StructuredRecipe(
        dishName="Carrot Halwa (Inferred from ingredients)",
        summary="Traditional carrot dessert.",
        ingredients=[
            Ingredient(name="Ghee", spokenQuantity="some", isVague=True, provenance="explicit"),
            Ingredient(name="Salt", spokenQuantity="a little", isVague=True, provenance="explicit"),
        ],
        steps=[
            RecipeStep(
                stepNumber=1,
                instruction="Add some ghee and roast cashews until golden.",
                sensoryCues=["Visual: golden cashews"],
                explicitTiming=None,
                provenance="explicit",
            )
        ],
        culturalExpressions=[
            CulturalExpression(
                phrase="until the raw smell goes away",
                meaning="Cook until raw moisture evaporates and aroma turns nutty.",
            )
        ],
        aiOrganizedNotes=["Grouped continuous narration into sequential steps."],
        missingInformation=["Sugar/sweetener was implied ('balance the sweetness') but omitted."],
    )


class TestRecipeProcessor(unittest.TestCase):
    def test_deterministic_audit_strips_fabricated_numbers(self) -> None:
        raw_transcript = (
            "First add some ghee, then roast cashews until golden. "
            "Pour milk and add a little salt to balance the sweetness."
        )
        hallucinated = StructuredRecipe(
            dishName="Carrot Halwa",
            summary="Sweet carrot dessert",
            ingredients=[
                Ingredient(name="Ghee", spokenQuantity="2 tbsp", isVague=False, provenance="explicit"),
                Ingredient(name="Sugar", spokenQuantity="half cup", isVague=False, provenance="explicit"),
                Ingredient(name="Salt", spokenQuantity="a little", isVague=False, provenance="explicit"),
            ],
            steps=[
                RecipeStep(
                    stepNumber=1,
                    instruction="Add 2 tbsp ghee and roast cashews.",
                    sensoryCues=["Visual: golden"],
                    explicitTiming="10 minutes",
                    provenance="explicit",
                )
            ],
            missingInformation=[],
        )

        audited = audit_recipe_deterministically(hallucinated, raw_transcript)

        self.assertEqual(audited.ingredients[0].spokenQuantity, "not specified")
        self.assertTrue(audited.ingredients[0].isVague)
        self.assertEqual(audited.ingredients[1].spokenQuantity, "not specified")
        self.assertTrue(audited.ingredients[1].isVague)
        self.assertEqual(audited.ingredients[2].spokenQuantity, "a little")
        self.assertTrue(audited.ingredients[2].isVague)
        self.assertIsNone(audited.steps[0].explicitTiming)
        self.assertTrue(any("Ghee" in m for m in audited.missingInformation))
        self.assertTrue(any("Sugar" in m for m in audited.missingInformation))
        self.assertTrue(any("Step 1" in m for m in audited.missingInformation))

    def test_invoke_agent_fails_fast_on_aws_client_error(self) -> None:
        # pyrefly: ignore[missing-source-for-stubs]
        from botocore.exceptions import ClientError

        mock_agent = MagicMock()
        mock_agent.structured_output.side_effect = ClientError(
            {"Error": {"Code": "AccessDeniedException", "Message": "Denied"}},
            "InvokeModel",
        )

        with patch("agent._create_strands_agent", return_value=mock_agent):
            with self.assertRaises(ClientError):
                extract_recipe_with_strands("Add some ghee.")

        # Must not retry/call Bedrock multiple times on AWS ClientError
        self.assertEqual(mock_agent.structured_output.call_count, 1)
        self.assertEqual(mock_agent.call_count, 0)

    def test_sample_transcripts_exist_and_non_empty(self) -> None:
        transcripts_dir = ROOT / "samples" / "transcripts"
        txt_files = sorted(transcripts_dir.glob("*.txt"))
        self.assertEqual(len(txt_files), 5)
        for tf in txt_files:
            self.assertGreater(len(tf.read_text(encoding="utf-8").strip()), 20)

    def test_two_pass_strands_extraction_with_mocked_agents(self) -> None:
        raw = (ROOT / "samples" / "transcripts" / "01_carrot_halwa.txt").read_text(encoding="utf-8")
        expected = _build_carrot_halwa_structured()

        mock_agent = MagicMock()
        mock_agent.structured_output.return_value = expected

        with patch("agent._create_strands_agent", return_value=mock_agent) as factory:
            result = extract_recipe_with_strands(raw, speaker_name="Paati")

        self.assertEqual(factory.call_count, 2)
        self.assertEqual(mock_agent.structured_output.call_count, 2)
        self.assertEqual(result.ingredients[0].spokenQuantity, "some")
        self.assertTrue(result.ingredients[1].isVague)

    def test_lambda_handler_eventbridge_completed(self) -> None:
        transcribe_json = (
            ROOT / "samples" / "transcripts" / "01_carrot_halwa_transcribe.json"
        ).read_bytes()

        mock_s3 = MagicMock()
        mock_s3.get_object.return_value = {"Body": MagicMock(read=lambda: transcribe_json)}

        mock_table = MagicMock()
        mock_table.get_item.side_effect = [
            {"Item": {"familyId": "mcpcoders-demo"}},  # LOOKUP pointer
            {"Item": {"title": "Paati's Carrot Halwa", "speakerName": "Paati", "languageMode": "en-IN"}},
        ]
        mock_ddb = MagicMock()
        mock_ddb.Table.return_value = mock_table

        sample_structured = _build_carrot_halwa_structured()

        with (
            patch.dict("os.environ", {"MEDIA_BUCKET": "test-bucket", "RECIPES_TABLE": "AndaazSeRecipes"}),
            patch("handler.boto3.client", return_value=mock_s3),
            patch("handler.boto3.resource", return_value=mock_ddb),
            patch("handler.extract_recipe_with_strands", return_value=sample_structured),
        ):
            res = handler.lambda_handler(
                {
                    "source": "aws.transcribe",
                    "detail-type": "Transcribe Job State Change",
                    "detail": {
                        "TranscriptionJobName": "andaaz-01JFA9X2K8M3P",
                        "TranscriptionJobStatus": "COMPLETED",
                    },
                },
                None,
            )

        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], "READY")
        self.assertEqual(mock_table.update_item.call_count, 2)

    def test_merge_clarification_preserves_honesty(self) -> None:
        existing = _build_carrot_halwa_structured()
        updated = StructuredRecipe(
            dishName=existing.dishName,
            summary=existing.summary,
            ingredients=[
                *existing.ingredients,
                Ingredient(name="Jaggery", spokenQuantity="3 tbsp", isVague=False, provenance="explicit"),
            ],
            steps=existing.steps,
            culturalExpressions=existing.culturalExpressions,
            aiOrganizedNotes=[
                *existing.aiOrganizedNotes,
                "Merged follow-up clarification adding 3 tbsp jaggery.",
            ],
            missingInformation=[],
        )

        mock_agent = MagicMock()
        mock_agent.structured_output.return_value = updated

        with patch("agent._create_strands_agent", return_value=mock_agent):
            merged = merge_clarification_with_strands(
                existing_recipe=existing,
                clarification_transcript="Add 3 tbsp jaggery on medium flame.",
                original_transcript="Add some ghee and a little salt to balance the sweetness.",
            )

        self.assertEqual(merged.ingredients[-1].spokenQuantity, "3 tbsp")
        self.assertFalse(merged.ingredients[-1].isVague)

    def test_handler_clarification_job_merges_existing_recipe(self) -> None:
        clarify_json = b'{"results":{"transcripts":[{"transcript":"Use medium flame and 3 tbsp jaggery."}]},"status":"COMPLETED"}'
        mock_s3 = MagicMock()
        mock_s3.get_object.return_value = {"Body": MagicMock(read=lambda: clarify_json)}

        existing_recipe = _build_carrot_halwa_structured()
        mock_table = MagicMock()
        mock_table.get_item.side_effect = [
            {"Item": {"familyId": "mcpcoders-demo"}},
            {
                "Item": {
                    "title": "Paati's Carrot Halwa",
                    "speakerName": "Paati",
                    "languageMode": "en-IN",
                    "rawTranscript": "Add some ghee.",
                    "structuredRecipe": existing_recipe.model_dump(),
                    "clarificationHistory": [],
                }
            },
        ]
        mock_ddb = MagicMock()
        mock_ddb.Table.return_value = mock_table

        with (
            patch.dict("os.environ", {"MEDIA_BUCKET": "test-bucket", "RECIPES_TABLE": "AndaazSeRecipes"}),
            patch("handler.boto3.client", return_value=mock_s3),
            patch("handler.boto3.resource", return_value=mock_ddb),
            patch("handler.merge_clarification_with_strands", return_value=existing_recipe) as merge_mock,
        ):
            res = handler.lambda_handler(
                {
                    "source": "aws.transcribe",
                    "detail-type": "Transcribe Job State Change",
                    "detail": {
                        "TranscriptionJobName": "andaaz-clarify-01JFA9X2K8M3P-CL123",
                        "TranscriptionJobStatus": "COMPLETED",
                    },
                },
                None,
            )

        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], "READY")
        merge_mock.assert_called_once()
        mock_s3.get_object.assert_called_with(
            Bucket="test-bucket", Key="transcripts/01JFA9X2K8M3P-clarify-CL123.json"
        )


if __name__ == "__main__":
    unittest.main()
