"""Unit tests for backend/api_handler/app.py HTTP API endpoints."""

from __future__ import annotations

import json
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import MagicMock, patch

ROOT = Path(__file__).resolve().parents[2]
API_DIR = ROOT / "backend" / "api_handler"
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from _boto_stub import ensure_boto_available

ensure_boto_available()

import app  # noqa: E402


class TestApiHandler(unittest.TestCase):
    def test_health_endpoint(self) -> None:
        resp = app.lambda_handler(
            {"requestContext": {"http": {"method": "GET", "path": "/health"}}},
            None,
        )
        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertTrue(body["ok"])
        self.assertEqual(body["service"], "andaaz-se-api")

    def test_upload_url_rejects_non_audio_and_oversized(self) -> None:
        with (
            patch.dict("os.environ", {"MEDIA_BUCKET": "b", "RECIPES_TABLE": "t"}),
            patch("app._get_clients", return_value=(MagicMock(), MagicMock(), MagicMock(), MagicMock())),
        ):
            bad_type = app.lambda_handler(
                {
                    "requestContext": {"http": {"method": "POST", "path": "/recipes/upload-url"}},
                    "body": json.dumps(
                        {
                            "familyId": "mcpcoders-demo",
                            "fileName": "hack.exe",
                            "contentType": "application/octet-stream",
                            "fileSizeBytes": 1024,
                        }
                    ),
                },
                None,
            )
            self.assertEqual(bad_type["statusCode"], 400)

            too_big = app.lambda_handler(
                {
                    "requestContext": {"http": {"method": "POST", "path": "/recipes/upload-url"}},
                    "body": json.dumps(
                        {
                            "familyId": "mcpcoders-demo",
                            "fileName": "huge.wav",
                            "contentType": "audio/wav",
                            "fileSizeBytes": 30 * 1024 * 1024,
                        }
                    ),
                },
                None,
            )
            self.assertEqual(too_big["statusCode"], 400)

    def test_create_upload_url_and_start_process(self) -> None:
        mock_s3 = MagicMock()
        mock_s3.generate_presigned_url.return_value = "https://s3.example/presigned-put"
        mock_s3.head_object.return_value = {"ContentLength": 4096}

        mock_transcribe = MagicMock()
        mock_table = MagicMock()
        mock_ddb = MagicMock()
        mock_ddb.Table.return_value = mock_table

        with (
            patch.dict("os.environ", {"MEDIA_BUCKET": "b", "RECIPES_TABLE": "t"}),
            patch("app._get_clients", return_value=(mock_s3, mock_transcribe, MagicMock(), mock_ddb)),
        ):
            create_resp = app.lambda_handler(
                {
                    "requestContext": {"http": {"method": "POST", "path": "/recipes/upload-url"}},
                    "body": json.dumps(
                        {
                            "familyId": "mcpcoders-demo",
                            "fileName": "halwa.webm",
                            "contentType": "audio/webm;codecs=opus",
                            "fileSizeBytes": 4096,
                            "speakerName": "Paati",
                            "languageMode": "en-IN",
                        }
                    ),
                },
                None,
            )
            self.assertEqual(create_resp["statusCode"], 201)
            created = json.loads(create_resp["body"])
            self.assertTrue(created["audioS3Key"].startswith("raw-audio/"))
            self.assertEqual(created["contentType"], "audio/webm")
            self.assertEqual(mock_table.put_item.call_count, 2)  # Recipe + LOOKUP pointer

            rid = created["recipeId"]
            mock_table.get_item.return_value = {
                "Item": {
                    "PK": "FAMILY#mcpcoders-demo",
                    "SK": f"RECIPE#{rid}",
                    "recipeId": rid,
                    "familyId": "mcpcoders-demo",
                    "audioS3Key": created["audioS3Key"],
                    "audioMimeType": "audio/webm",
                    "languageMode": "en-IN",
                }
            }

            proc_resp = app.lambda_handler(
                {
                    "requestContext": {"http": {"method": "POST", "path": f"/recipes/{rid}/process"}},
                    "pathParameters": {"recipeId": rid},
                    "body": json.dumps({"familyId": "mcpcoders-demo", "languageMode": "en-IN"}),
                },
                None,
            )
            self.assertEqual(proc_resp["statusCode"], 202)
            self.assertEqual(json.loads(proc_resp["body"])["status"], "TRANSCRIBING")
            mock_transcribe.start_transcription_job.assert_called_once()

    def test_get_recipe_triggers_transcribe_fallback_after_15s(self) -> None:
        stale_ts = (datetime.now(timezone.utc) - timedelta(seconds=25)).strftime(
            "%Y-%m-%dT%H:%M:%SZ"
        )
        mock_s3 = MagicMock()
        mock_s3.generate_presigned_url.return_value = "https://s3.example/presigned-get"

        mock_transcribe = MagicMock()
        mock_transcribe.get_transcription_job.return_value = {
            "TranscriptionJob": {"TranscriptionJobStatus": "COMPLETED"}
        }

        mock_lambda = MagicMock()
        mock_table = MagicMock()
        mock_table.get_item.return_value = {
            "Item": {
                "PK": "FAMILY#mcpcoders-demo",
                "SK": "RECIPE#R1",
                "recipeId": "R1",
                "familyId": "mcpcoders-demo",
                "status": "TRANSCRIBING",
                "audioS3Key": "raw-audio/R1.webm",
                "transcribeJobName": "andaaz-R1",
                "updatedAt": stale_ts,
            }
        }
        mock_ddb = MagicMock()
        mock_ddb.Table.return_value = mock_table

        with (
            patch.dict(
                "os.environ",
                {
                    "MEDIA_BUCKET": "b",
                    "RECIPES_TABLE": "t",
                    "PROCESSOR_FUNCTION_NAME": "andaaz-se-processor",
                },
            ),
            patch("app._get_clients", return_value=(mock_s3, mock_transcribe, mock_lambda, mock_ddb)),
        ):
            resp = app.lambda_handler(
                {
                    "requestContext": {"http": {"method": "GET", "path": "/recipes/R1"}},
                    "pathParameters": {"recipeId": "R1"},
                    "queryStringParameters": {"familyId": "mcpcoders-demo"},
                },
                None,
            )
            self.assertEqual(resp["statusCode"], 200)
            data = json.loads(resp["body"])
            self.assertEqual(data["audioPlaybackUrl"], "https://s3.example/presigned-get")
            mock_lambda.invoke.assert_called_once()

    def test_clarify_upload_url_and_start_clarify(self) -> None:
        mock_s3 = MagicMock()
        mock_s3.generate_presigned_url.return_value = "https://s3.example/clarify-put"
        mock_s3.head_object.return_value = {"ContentLength": 2048}

        mock_transcribe = MagicMock()
        mock_table = MagicMock()
        mock_table.get_item.return_value = {
            "Item": {
                "PK": "FAMILY#mcpcoders-demo",
                "SK": "RECIPE#R1",
                "recipeId": "R1",
                "familyId": "mcpcoders-demo",
                "languageMode": "en-IN",
            }
        }
        mock_ddb = MagicMock()
        mock_ddb.Table.return_value = mock_table

        with (
            patch.dict("os.environ", {"MEDIA_BUCKET": "b", "RECIPES_TABLE": "t"}),
            patch("app._get_clients", return_value=(mock_s3, mock_transcribe, MagicMock(), mock_ddb)),
        ):
            url_resp = app.lambda_handler(
                {
                    "requestContext": {"http": {"method": "POST", "path": "/recipes/R1/clarify-url"}},
                    "pathParameters": {"recipeId": "R1"},
                    "body": json.dumps(
                        {
                            "familyId": "mcpcoders-demo",
                            "fileName": "clarify.webm",
                            "contentType": "audio/webm",
                            "fileSizeBytes": 2048,
                        }
                    ),
                },
                None,
            )
            self.assertEqual(url_resp["statusCode"], 201)
            url_data = json.loads(url_resp["body"])
            self.assertIn("clarificationId", url_data)
            self.assertTrue(url_data["audioS3Key"].startswith("raw-audio/R1-clarify-"))

            start_resp = app.lambda_handler(
                {
                    "requestContext": {"http": {"method": "POST", "path": "/recipes/R1/clarify"}},
                    "pathParameters": {"recipeId": "R1"},
                    "body": json.dumps(
                        {
                            "familyId": "mcpcoders-demo",
                            "clarificationId": url_data["clarificationId"],
                            "audioS3Key": url_data["audioS3Key"],
                            "contentType": "audio/webm",
                            "languageMode": "en-IN",
                        }
                    ),
                },
                None,
            )
            self.assertEqual(start_resp["statusCode"], 202)
            self.assertEqual(json.loads(start_resp["body"])["status"], "TRANSCRIBING")
            mock_transcribe.start_transcription_job.assert_called_once()


if __name__ == "__main__":
    unittest.main()
