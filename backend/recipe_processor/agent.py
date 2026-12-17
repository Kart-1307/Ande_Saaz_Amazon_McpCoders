"""Two-pass AWS Strands Agents + Amazon Bedrock recipe extractor with anti-hallucination audit."""

from __future__ import annotations

import json
import os
import re
from typing import Any, Optional

try:
    from .schemas import Ingredient, RecipeStep, StructuredRecipe
except ImportError:
    from schemas import Ingredient, RecipeStep, StructuredRecipe

VAGUE_PHRASES = (
    "some",
    "a little",
    "little",
    "bit",
    "a bit",
    "pinch",
    "a pinch",
    "handful",
    "a handful",
    "konjam",
    "thoda",
    "thoda sa",
    "oru kai alavu",
    "kai alavu",
    "as needed",
    "to taste",
    "enough",
    "few",
    "a few",
    "approx",
    "approximately",
    "not specified",
    "unstated",
)

VAGUE_PATTERN = re.compile(
    r"\b(?:" + "|".join(re.escape(p) for p in sorted(VAGUE_PHRASES, key=len, reverse=True)) + r")\b",
    re.IGNORECASE,
)

WRITTEN_NUMBERS = {
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "half",
    "quarter",
    "dozen",
}

MEASUREMENT_UNITS = {
    "tbsp",
    "tablespoon",
    "tablespoons",
    "tsp",
    "teaspoon",
    "teaspoons",
    "cup",
    "cups",
    "ml",
    "l",
    "liter",
    "liters",
    "litre",
    "litres",
    "g",
    "gm",
    "gms",
    "gram",
    "grams",
    "kg",
    "oz",
    "ounce",
    "ounces",
    "lb",
    "lbs",
    "pound",
    "pounds",
    "minute",
    "minutes",
    "min",
    "mins",
    "hour",
    "hours",
    "hr",
    "hrs",
    "second",
    "seconds",
    "sec",
    "secs",
    "celsius",
    "fahrenheit",
}

EXTRACTION_SYSTEM_PROMPT = """You are Andaaz Se, a culinary heritage archivist preserving spoken family recipes with strict epistemic honesty.

Your job is to convert an oral recipe transcript into structured JSON matching the StructuredRecipe schema.

CRITICAL ANTI-HALLUCINATION RULES:
1. NEVER invent numeric measurements (no '2 tbsp', '1/2 cup', '100g', '180C', '10 minutes') unless those exact numbers and units were spoken in the transcript.
2. When the speaker uses qualitative/vague quantities ('some', 'a little', 'konjam', 'thoda sa', 'oru kai alavu', 'pinch', 'to taste') or omits a quantity, set `isVague: true` and set `spokenQuantity` to the exact spoken phrase or `"not specified"`.
3. Capture all sensory cues (Visual, Aroma, Sound, Texture) in `sensoryCues` (e.g., `"Visual: cashews turn golden"`, `"Aroma: raw smell goes away"`).
4. Set `explicitTiming` to `null` unless a timing phrase was actually spoken (e.g., `"a few minutes (approx)"` or `"5 minutes"`).
5. Record traditional/regional expressions (e.g., `"until the raw smell goes away"`, `"konjam"`, `"tadka"`) in `culturalExpressions` with helpful beginner meanings.
6. Put any unstated or implied details (flame/heat level, implied sweeteners/water, missing quantities, final consistency cues) in `missingInformation`.
7. If the dish name was not spoken and no title hint was given, label it `"<Dish> (Inferred from ingredients)"`.
8. Keep `aiOrganizedNotes` transparent about any grouping or sequencing you performed on continuous speech.
9. When the transcript contains Tamil, Hindi, or mixed regional speech (`ta-IN`, `hi-IN`, `auto`), populate `bilingualGlosses` with key original-script phrases and their faithful English meanings while keeping `steps` and `ingredients` clear in English.

Return ONLY valid JSON matching StructuredRecipe with keys:
dishName, summary, ingredients, steps, culturalExpressions, bilingualGlosses, aiOrganizedNotes, missingInformation."""

AUDIT_SYSTEM_PROMPT = """You are an anti-hallucination auditor verifying a StructuredRecipe JSON against the original spoken transcript.

Inspect every ingredient `spokenQuantity`, every step `instruction` and `explicitTiming`, and `missingInformation`:
1. Check every `spokenQuantity` against the raw transcript. If a numeric measurement appears that was NOT spoken verbatim in the transcript, replace it with `"not specified"` or the exact vague phrase from the transcript and set `isVague: true`.
2. Ensure every vague spoken word (`some`, `a little`, `konjam`, `thoda sa`, `handful`, `not specified`, `to taste`) has `isVague: true`.
3. Check every `explicitTiming`. If a duration was NOT spoken in the transcript, set `explicitTiming` to `null`.
4. Ensure implied or unstated details (e.g. implied sweetener when speaker says "balance the sweetness", unstated stove flame/heat level, unstated water/quantities) are listed clearly in `missingInformation`.
5. Preserve all genuine spoken sensory cues and cultural expressions.

Return ONLY the corrected, valid JSON matching StructuredRecipe."""


def _strip_json_fences(raw_text: str) -> str:
    """Strip markdown code fences and isolate the outer JSON object."""
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end >= start:
        return text[start : end + 1]
    return text


def _contains_number_token(text: str) -> list[str]:
    """Return numeric digit tokens present in text."""
    return re.findall(r"\b\d+(?:\.\d+|/\d+)?\b", text.lower())


def _extract_word_tokens(text: str) -> set[str]:
    """Return lowercase alphabetic word tokens present in text."""
    return set(re.findall(r"\b[a-z]+\b", text.lower()))


def _has_unspoken_measurement(phrase: str, transcript_numbers: set[str], transcript_words: set[str]) -> bool:
    """Return True if phrase contains numeric digits or exact units absent from the transcript."""
    nums = _contains_number_token(phrase)
    if nums and not all(num in transcript_numbers for num in nums):
        return True

    words = _extract_word_tokens(phrase)
    has_written_num = bool(words & WRITTEN_NUMBERS)
    has_unit = bool(words & MEASUREMENT_UNITS)
    if has_written_num and has_unit:
        if not ((words & WRITTEN_NUMBERS) <= transcript_words and (words & MEASUREMENT_UNITS) <= transcript_words):
            return True
    elif has_unit and not (words & MEASUREMENT_UNITS) <= transcript_words:
        return True

    return False


def audit_recipe_deterministically(
    recipe: StructuredRecipe, raw_transcript: str
) -> StructuredRecipe:
    """Deterministic safety net ensuring zero fabricated numbers/units or mislabeled vagueness."""
    transcript_lower = raw_transcript.lower()
    transcript_numbers = set(_contains_number_token(transcript_lower))
    transcript_words = _extract_word_tokens(transcript_lower)

    audited_ingredients: list[Ingredient] = []
    extra_missing: list[str] = []

    for ing in recipe.ingredients:
        qty = (ing.spokenQuantity or "not specified").strip()
        qty_lower = qty.lower()
        is_vague = ing.isVague

        if _has_unspoken_measurement(qty_lower, transcript_numbers, transcript_words):
            extra_missing.append(
                f"Exact quantity for {ing.name} was not stated in the original audio."
            )
            qty = "not specified"
            is_vague = True

        if VAGUE_PATTERN.search(qty_lower) or not (
            _contains_number_token(qty_lower) or (_extract_word_tokens(qty_lower) & WRITTEN_NUMBERS)
        ):
            is_vague = True

        audited_ingredients.append(
            Ingredient(
                name=ing.name.strip(),
                spokenQuantity=qty,
                isVague=is_vague,
                provenance=ing.provenance,
            )
        )

    audited_steps: list[RecipeStep] = []
    for idx, step in enumerate(recipe.steps, start=1):
        timing = step.explicitTiming
        if timing and _has_unspoken_measurement(timing, transcript_numbers, transcript_words):
            timing = None
            extra_missing.append(
                f"Exact timing for step {idx} was not stated in the original audio."
            )

        step_nums = _contains_number_token(step.instruction)
        if step_nums and not all(num in transcript_numbers for num in step_nums):
            extra_missing.append(
                f"Step {idx} references numeric details not found verbatim in the original audio."
            )

        audited_steps.append(
            RecipeStep(
                stepNumber=idx,
                instruction=step.instruction.strip(),
                sensoryCues=[c.strip() for c in step.sensoryCues if c.strip()],
                explicitTiming=timing,
                provenance=step.provenance,
            )
        )

    combined_missing: list[str] = []
    seen_missing: set[str] = set()
    for item in [*recipe.missingInformation, *extra_missing]:
        cleaned = item.strip()
        if cleaned and cleaned.lower() not in seen_missing:
            seen_missing.add(cleaned.lower())
            combined_missing.append(cleaned)

    return StructuredRecipe(
        dishName=recipe.dishName.strip(),
        summary=recipe.summary.strip(),
        ingredients=audited_ingredients,
        steps=audited_steps,
        culturalExpressions=recipe.culturalExpressions,
        bilingualGlosses=recipe.bilingualGlosses,
        aiOrganizedNotes=recipe.aiOrganizedNotes,
        missingInformation=combined_missing,
    )


def _create_strands_agent(system_prompt: str, model_id: str, region: str) -> Any:
    """Instantiate a Strands Agent configured with Amazon Bedrock."""
    from strands import Agent  # type: ignore[import-not-found]
    from strands.models import BedrockModel  # type: ignore[import-not-found]

    try:
        bedrock_model = BedrockModel(
            model_id=model_id,
            region_name=region,
            temperature=0.1,
        )
    except TypeError:
        bedrock_model = BedrockModel(model_id=model_id, region_name=region)

    return Agent(model=bedrock_model, system_prompt=system_prompt)


def _is_aws_transport_error(exc: Exception) -> bool:
    """Return True for Bedrock/AWS API errors that should fail fast instead of retrying."""
    mod = type(exc).__module__ or ""
    return mod.startswith("botocore") or "ClientError" in type(exc).__name__


def _invoke_agent_json(agent: Any, prompt: str) -> StructuredRecipe:
    """Invoke Strands Agent cleanly without duplicating Bedrock calls on API/auth errors."""
    structured_method = getattr(agent, "structured_output", None)
    if callable(structured_method):
        try:
            structured_res = structured_method(StructuredRecipe, prompt)
            if isinstance(structured_res, StructuredRecipe):
                return structured_res
        except Exception as exc:
            if _is_aws_transport_error(exc):
                raise
            # Only fall through to plain JSON prompt if structured_output isn't supported
    else:
        try:
            result = agent(prompt, structured_output_model=StructuredRecipe)
            structured = getattr(result, "structured_output", None)
            if isinstance(structured, StructuredRecipe):
                return structured
        except TypeError:
            pass
        except Exception as exc:
            if _is_aws_transport_error(exc):
                raise

    response = agent(prompt)
    raw_text = str(response)
    cleaned_json = _strip_json_fences(raw_text)
    try:
        data = json.loads(cleaned_json)
    except json.JSONDecodeError as exc:
        raise ValueError(
            f"Strands agent did not return valid StructuredRecipe JSON: {raw_text[:200]}"
        ) from exc
    return StructuredRecipe.model_validate(data)


def extract_recipe_with_strands(
    raw_transcript: str,
    title_hint: Optional[str] = None,
    speaker_name: Optional[str] = None,
    language_mode: str = "en-IN",
    model_id: Optional[str] = None,
    region: Optional[str] = None,
) -> StructuredRecipe:
    """Run the 2-pass Strands + Bedrock extraction and anti-hallucination self-audit."""
    if not raw_transcript or not raw_transcript.strip():
        raise ValueError("Transcript text is empty; cannot extract a recipe.")

    resolved_model = model_id or os.environ.get(
        "BEDROCK_MODEL_ID", "anthropic.claude-3-haiku-20240307-v1:0"
    )
    resolved_region = region or os.environ.get(
        "AWS_REGION_NAME", os.environ.get("AWS_REGION", "us-east-1")
    )

    context_lines = [f"Language Mode: {language_mode}"]
    if title_hint:
        context_lines.append(f"Optional Dish Title Hint from Uploader: {title_hint}")
    if speaker_name:
        context_lines.append(f"Speaker: {speaker_name}")

    pass1_prompt = (
        "\n".join(context_lines)
        + "\n\nRaw Spoken Transcript:\n"
        + f'"""\n{raw_transcript.strip()}\n"""\n\n'
        + "Extract the StructuredRecipe JSON strictly following all anti-hallucination rules."
    )

    extractor_agent = _create_strands_agent(
        EXTRACTION_SYSTEM_PROMPT, resolved_model, resolved_region
    )
    draft_recipe = _invoke_agent_json(extractor_agent, pass1_prompt)

    pass2_prompt = (
        "Original Spoken Transcript:\n"
        + f'"""\n{raw_transcript.strip()}\n"""\n\n'
        + "Draft StructuredRecipe JSON to Audit:\n"
        + draft_recipe.model_dump_json(indent=2)
        + "\n\nVerify every quantity, timing, and missing detail against the transcript."
    )

    auditor_agent = _create_strands_agent(
        AUDIT_SYSTEM_PROMPT, resolved_model, resolved_region
    )
    audited_recipe = _invoke_agent_json(auditor_agent, pass2_prompt)

    return audit_recipe_deterministically(audited_recipe, raw_transcript)


CLARIFICATION_SYSTEM_PROMPT = """You are Andaaz Se updating an existing StructuredRecipe using a follow-up voice clarification from the family cook.

RULES:
1. Merge ONLY details explicitly stated in the follow-up clarification transcript into `ingredients`, `steps`, `culturalExpressions`, `bilingualGlosses`, and `aiOrganizedNotes`.
2. Remove items from `missingInformation` ONLY if the follow-up clarification genuinely answered them. Keep any still-unstated items in `missingInformation`.
3. NEVER invent numeric measurements not spoken in either the original transcript or the clarification transcript.
4. Preserve all existing grounded facts and record a transparent note in `aiOrganizedNotes` describing what the follow-up clarification resolved.

Return ONLY valid JSON matching StructuredRecipe."""


def merge_clarification_with_strands(
    existing_recipe: StructuredRecipe,
    clarification_transcript: str,
    original_transcript: str,
    language_mode: str = "en-IN",
    model_id: Optional[str] = None,
    region: Optional[str] = None,
) -> StructuredRecipe:
    """Merge a follow-up clarification recording into an existing recipe with 2-pass audit."""
    if not clarification_transcript or not clarification_transcript.strip():
        raise ValueError("Clarification transcript is empty; nothing to merge.")

    resolved_model = model_id or os.environ.get(
        "BEDROCK_MODEL_ID", "anthropic.claude-3-haiku-20240307-v1:0"
    )
    resolved_region = region or os.environ.get(
        "AWS_REGION_NAME", os.environ.get("AWS_REGION", "us-east-1")
    )

    combined_transcript = f"{original_transcript.strip()}\n\n[Clarification]: {clarification_transcript.strip()}"

    merge_prompt = (
        f"Language Mode: {language_mode}\n\n"
        + "Existing StructuredRecipe JSON:\n"
        + existing_recipe.model_dump_json(indent=2)
        + "\n\nFollow-Up Spoken Clarification:\n"
        + f'"""\n{clarification_transcript.strip()}\n"""\n\n'
        + "Merge the clarification into StructuredRecipe while keeping strict epistemic honesty."
    )

    merger_agent = _create_strands_agent(
        CLARIFICATION_SYSTEM_PROMPT, resolved_model, resolved_region
    )
    merged_draft = _invoke_agent_json(merger_agent, merge_prompt)

    audit_prompt = (
        "Combined Spoken Transcripts (Original + Follow-Up Clarification):\n"
        + f'"""\n{combined_transcript}\n"""\n\n'
        + "Updated StructuredRecipe JSON to Audit:\n"
        + merged_draft.model_dump_json(indent=2)
        + "\n\nVerify every quantity, timing, and missing detail against the combined transcripts."
    )

    auditor_agent = _create_strands_agent(
        AUDIT_SYSTEM_PROMPT, resolved_model, resolved_region
    )
    audited = _invoke_agent_json(auditor_agent, audit_prompt)

    return audit_recipe_deterministically(audited, combined_transcript)


if __name__ == "__main__":
    import argparse
    from pathlib import Path

    parser = argparse.ArgumentParser(
        description="Run live AWS Strands + Amazon Bedrock extraction on a transcript file"
    )
    parser.add_argument(
        "--transcript-file",
        type=str,
        required=True,
        help="Path to a plain-text transcript file",
    )
    args = parser.parse_args()

    transcript_text = Path(args.transcript_file).read_text(encoding="utf-8")
    result = extract_recipe_with_strands(transcript_text)
    print(result.model_dump_json(indent=2))
