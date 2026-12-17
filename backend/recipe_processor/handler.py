"""AWS Lambda handler for andaaz-se-processor (EventBridge & direct fallback)."""

from __future__ import annotations

import json
import logging
import os
import time
from datetime import datetime, timezone
from typing import Any, Optional

import boto3  # type: ignore[import-not-found]
from botocore.exceptions import ClientError  # type: ignore[import-not-found]

try:
    from .agent import extract_recipe_with_strands, merge_clarification_with_strands
    from .schemas import StructuredRecipe
except ImportError:
    from agent import extract_recipe_with_strands, merge_clarification_with_strands
    from schemas import StructuredRecipe

logger = logging.getLogger()
logger.setLevel(logging.INFO)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _log_structured(
    level: str,
    message: str,
    recipe_id: Optional[str] = None,
    job_name: Optional[str] = None,
    latency_ms: Optional[int] = None,
    extra: Optional[dict[str, Any]] = None,
) -> None:
    payload: dict[str, Any] = {
        "timestamp": _utc_now_iso(),
        "service": "andaaz-se-processor",
        "level": level,
        "message": message,
        "recipeId": recipe_id,
        "jobName": job_name,
    }
    if latency_ms is not None:
        payload["latencyMs"] = latency_ms
    if extra:
        payload.update(extra)
    log_fn = logger.error if level == "ERROR" else logger.info
    log_fn(json.dumps(payload))


def _parse_job_identity(job_name: str) -> tuple[str, Optional[str]]:
    """Return (recipe_id, clarify_id) from Transcribe job name."""
    if job_name.startswith("andaaz-clarify-"):
        remainder = job_name.removeprefix("andaaz-clarify-")
        if "-" in remainder:
            rid, cid = remainder.split("-", 1)
            return rid, cid
        return remainder, None
    recipe_id = job_name.removeprefix("andaaz-") if job_name.startswith("andaaz-") else job_name
    return recipe_id, None


def _parse_event(event: dict[str, Any]) -> tuple[str, Optional[str], str, str, Optional[str], Optional[str]]:
    """Return (recipe_id, clarify_id, job_name, job_status, family_id, failure_reason)."""
    if "detail" in event and isinstance(event["detail"], dict):
        detail = event["detail"]
        job_name = detail.get("TranscriptionJobName", "")
        job_status = detail.get("TranscriptionJobStatus", "")
        failure_reason = detail.get("FailureReason")
        recipe_id, clarify_id = _parse_job_identity(job_name)
        return recipe_id, clarify_id, job_name, job_status, event.get("familyId"), failure_reason

    recipe_id = event["recipeId"]
    job_name = event.get("transcribeJobName", f"andaaz-{recipe_id}")
    parsed_rid, clarify_id = _parse_job_identity(job_name)
    job_status = event.get("jobStatus", "COMPLETED")
    family_id = event.get("familyId")
    failure_reason = event.get("failureReason")
    return parsed_rid or recipe_id, clarify_id, job_name, job_status, family_id, failure_reason


def _resolve_family_id(table: Any, recipe_id: str, provided_family_id: Optional[str]) -> str:
    if provided_family_id:
        return provided_family_id
    resp = table.get_item(Key={"PK": f"LOOKUP#{recipe_id}", "SK": "POINTER"})
    item = resp.get("Item")
    if item and item.get("familyId"):
        return str(item["familyId"])
    return "mcpcoders-demo"


def _extract_transcript_text(transcript_payload: dict[str, Any]) -> str:
    transcripts = transcript_payload.get("results", {}).get("transcripts", [])
    if not transcripts:
        return ""
    return str(transcripts[0].get("transcript", "")).strip()


def _mark_failed(
    table: Any, family_id: str, recipe_id: str, error_message: str
) -> None:
    now = _utc_now_iso()
    table.update_item(
        Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"},
        UpdateExpression="SET #status = :failed, errorMessage = :err, updatedAt = :now",
        ExpressionAttributeNames={"#status": "status"},
        ExpressionAttributeValues={
            ":failed": "FAILED",
            ":err": error_message,
            ":now": now,
        },
    )


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    start_time = time.monotonic()
    bucket_name = os.environ["MEDIA_BUCKET"]
    table_name = os.environ["RECIPES_TABLE"]

    s3_client = boto3.client("s3")
    ddb = boto3.resource("dynamodb")
    table = ddb.Table(table_name)

    recipe_id, clarify_id, job_name, job_status, provided_family_id, failure_reason = _parse_event(event)
    family_id = _resolve_family_id(table, recipe_id, provided_family_id)

    _log_structured(
        "INFO",
        "Processor invoked",
        recipe_id=recipe_id,
        job_name=job_name,
        extra={"jobStatus": job_status, "familyId": family_id, "clarifyId": clarify_id},
    )

    if job_status == "FAILED":
        err = failure_reason or "Amazon Transcribe job failed."
        _mark_failed(table, family_id, recipe_id, err)
        latency_ms = int((time.monotonic() - start_time) * 1000)
        _log_structured(
            "ERROR",
            "Transcribe job failed",
            recipe_id=recipe_id,
            job_name=job_name,
            latency_ms=latency_ms,
            extra={"errorMessage": err},
        )
        return {"ok": False, "recipeId": recipe_id, "status": "FAILED", "error": err}

    try:
        table.update_item(
            Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"},
            UpdateExpression="SET #status = :extracting, updatedAt = :now",
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":extracting": "EXTRACTING",
                ":now": _utc_now_iso(),
            },
        )

        existing = table.get_item(
            Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"}
        ).get("Item", {})

        transcript_key = (
            f"transcripts/{recipe_id}-clarify-{clarify_id}.json"
            if clarify_id
            else f"transcripts/{recipe_id}.json"
        )
        s3_obj = s3_client.get_object(Bucket=bucket_name, Key=transcript_key)
        transcript_payload = json.loads(s3_obj["Body"].read().decode("utf-8"))
        spoken_text = _extract_transcript_text(transcript_payload)

        if not spoken_text:
            raise ValueError(
                "No speech was detected in the recording. Please record or upload a clearer audio clip."
            )

        now = _utc_now_iso()

        if clarify_id and existing.get("structuredRecipe"):
            existing_structured = StructuredRecipe.model_validate(existing["structuredRecipe"])
            orig_transcript = str(existing.get("rawTranscript") or "")
            structured = merge_clarification_with_strands(
                existing_recipe=existing_structured,
                clarification_transcript=spoken_text,
                original_transcript=orig_transcript,
                language_mode=existing.get("languageMode", "en-IN"),
            )
            combined_transcript = (
                f"{orig_transcript}\n\n[Follow-up clarification]: {spoken_text}".strip()
            )
            history = list(existing.get("clarificationHistory") or [])
            history.append({"clarificationId": clarify_id, "transcript": spoken_text, "addedAt": now})
            final_title = existing.get("title") or structured.dishName

            table.update_item(
                Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"},
                UpdateExpression=(
                    "SET #status = :ready, title = :title, rawTranscript = :raw, "
                    "structuredRecipe = :recipe, clarificationHistory = :hist, "
                    "errorMessage = :none, updatedAt = :now"
                ),
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={
                    ":ready": "READY",
                    ":title": final_title,
                    ":raw": combined_transcript,
                    ":recipe": structured.model_dump(),
                    ":hist": history,
                    ":none": None,
                    ":now": now,
                },
            )
        else:
            structured = extract_recipe_with_strands(
                raw_transcript=spoken_text,
                title_hint=existing.get("title"),
                speaker_name=existing.get("speakerName"),
                language_mode=existing.get("languageMode", "en-IN"),
            )
            final_title = existing.get("title") or structured.dishName

            table.update_item(
                Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"},
                UpdateExpression=(
                    "SET #status = :ready, title = :title, transcriptS3Key = :tkey, "
                    "rawTranscript = :raw, structuredRecipe = :recipe, "
                    "errorMessage = :none, updatedAt = :now"
                ),
                ExpressionAttributeNames={"#status": "status"},
                ExpressionAttributeValues={
                    ":ready": "READY",
                    ":title": final_title,
                    ":tkey": transcript_key,
                    ":raw": spoken_text,
                    ":recipe": structured.model_dump(),
                    ":none": None,
                    ":now": now,
                },
            )

        latency_ms = int((time.monotonic() - start_time) * 1000)
        _log_structured(
            "INFO",
            "Recipe structured and saved as READY",
            recipe_id=recipe_id,
            job_name=job_name,
            latency_ms=latency_ms,
        )
        return {"ok": True, "recipeId": recipe_id, "status": "READY"}

    except (ClientError, ValueError, KeyError) as exc:
        err_msg = str(exc)
        _mark_failed(table, family_id, recipe_id, err_msg)
        latency_ms = int((time.monotonic() - start_time) * 1000)
        _log_structured(
            "ERROR",
            "Processor failed",
            recipe_id=recipe_id,
            job_name=job_name,
            latency_ms=latency_ms,
            extra={"errorMessage": err_msg},
        )
        return {"ok": False, "recipeId": recipe_id, "status": "FAILED", "error": err_msg}
    except Exception as exc:
        err_msg = f"Unexpected processor error: {exc}"
        _mark_failed(table, family_id, recipe_id, err_msg)
        latency_ms = int((time.monotonic() - start_time) * 1000)
        _log_structured(
            "ERROR",
            "Unexpected processor failure",
            recipe_id=recipe_id,
            job_name=job_name,
            latency_ms=latency_ms,
            extra={"errorMessage": err_msg},
        )
        return {"ok": False, "recipeId": recipe_id, "status": "FAILED", "error": err_msg}
