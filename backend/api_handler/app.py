"""AWS Lambda HTTP API handler (andaaz-se-api) for Andaaz Se."""

from __future__ import annotations

import json
import logging
import os
import secrets
import time
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional

import boto3  # type: ignore[import-not-found]
from boto3.dynamodb.conditions import Key  # type: ignore[import-not-found]
from botocore.exceptions import ClientError  # type: ignore[import-not-found]

logger = logging.getLogger()
logger.setLevel(logging.INFO)

MAX_AUDIO_BYTES = 25 * 1024 * 1024  # 25 MB guardrail
DEFAULT_FAMILY_ID = "mcpcoders-demo"
SUPPORTED_LANGUAGES = {"en-IN", "ta-IN", "hi-IN", "auto"}
CROCKFORD_BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

MIME_TO_EXT_AND_FORMAT: dict[str, tuple[str, str]] = {
    "audio/webm": ("webm", "webm"),
    "audio/mp4": ("mp4", "mp4"),
    "audio/x-m4a": ("mp4", "mp4"),
    "audio/m4a": ("mp4", "mp4"),
    "audio/aac": ("mp4", "mp4"),
    "audio/mpeg": ("mp3", "mp3"),
    "audio/mp3": ("mp3", "mp3"),
    "audio/wav": ("wav", "wav"),
    "audio/x-wav": ("wav", "wav"),
    "audio/wave": ("wav", "wav"),
    "audio/ogg": ("ogg", "ogg"),
    "audio/flac": ("flac", "flac"),
}


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _utc_now_iso() -> str:
    return _utc_now().strftime("%Y-%m-%dT%H:%M:%SZ")


def _generate_ulid() -> str:
    """Generate a lexicographically sortable 26-char ULID using stdlib only."""
    timestamp_ms = int(time.time() * 1000)
    time_chars = []
    for _ in range(10):
        time_chars.append(CROCKFORD_BASE32[timestamp_ms & 31])
        timestamp_ms >>= 5
    time_part = "".join(reversed(time_chars))
    rand_part = "".join(secrets.choice(CROCKFORD_BASE32) for _ in range(16))
    return time_part + rand_part


def _json_default(obj: Any) -> Any:
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    raise TypeError(f"Object of type {type(obj).__name__} is not JSON serializable")


def _response(status_code: int, body: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type,Authorization",
            "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
        },
        "body": json.dumps(body, default=_json_default),
    }


def _log_structured(
    level: str,
    message: str,
    route: str,
    recipe_id: Optional[str] = None,
    latency_ms: Optional[int] = None,
    status_code: Optional[int] = None,
    extra: Optional[dict[str, Any]] = None,
) -> None:
    payload: dict[str, Any] = {
        "timestamp": _utc_now_iso(),
        "service": "andaaz-se-api",
        "level": level,
        "route": route,
        "message": message,
        "recipeId": recipe_id,
    }
    if latency_ms is not None:
        payload["latencyMs"] = latency_ms
    if status_code is not None:
        payload["statusCode"] = status_code
    if extra:
        payload.update(extra)
    log_fn = logger.error if level == "ERROR" else logger.info
    log_fn(json.dumps(payload))


def _normalize_mime(content_type: str) -> str:
    return content_type.split(";")[0].strip().lower()


def _resolve_ext_and_format(content_type: str, file_name: str) -> tuple[str, str]:
    base_mime = _normalize_mime(content_type)
    if base_mime in MIME_TO_EXT_AND_FORMAT:
        return MIME_TO_EXT_AND_FORMAT[base_mime]
    ext = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else "webm"
    if ext in ("webm", "mp4", "mp3", "wav", "ogg", "flac"):
        return ext, ext
    return "webm", "webm"


def _parse_body(event: dict[str, Any]) -> dict[str, Any]:
    raw_body = event.get("body") or "{}"
    if event.get("isBase64Encoded"):
        import base64

        raw_body = base64.b64decode(raw_body).decode("utf-8")
    parsed = json.loads(raw_body)
    if not isinstance(parsed, dict):
        raise ValueError("Request body must be a JSON object.")
    return parsed


def _get_clients() -> tuple[Any, Any, Any, Any]:
    s3_client = boto3.client("s3")
    transcribe_client = boto3.client("transcribe")
    lambda_client = boto3.client("lambda")
    ddb = boto3.resource("dynamodb")
    return s3_client, transcribe_client, lambda_client, ddb


def _handle_create_upload_url(
    event: dict[str, Any], s3_client: Any, table: Any, bucket: str
) -> tuple[int, dict[str, Any], Optional[str]]:
    body = _parse_body(event)
    family_id = str(body.get("familyId") or DEFAULT_FAMILY_ID).strip()
    file_name = str(body.get("fileName") or "recording.webm").strip()
    content_type = str(body.get("contentType") or "").strip()
    file_size_bytes = int(body.get("fileSizeBytes") or 0)
    speaker_name = str(body.get("speakerName") or "Family Elder").strip()
    title_hint = str(body.get("titleHint") or "").strip() or None
    language_mode = str(body.get("languageMode") or "en-IN").strip()

    base_mime = _normalize_mime(content_type)
    if not base_mime.startswith("audio/"):
        return (
            400,
            {"error": "Only audio/* uploads are permitted (e.g. audio/webm, audio/mp4, audio/mpeg, audio/wav)."},
            None,
        )
    if file_size_bytes <= 0 or file_size_bytes > MAX_AUDIO_BYTES:
        return (
            400,
            {"error": f"fileSizeBytes must be between 1 and {MAX_AUDIO_BYTES} bytes (25 MB)."},
            None,
        )
    if language_mode not in SUPPORTED_LANGUAGES:
        language_mode = "en-IN"

    recipe_id = _generate_ulid()
    ext, _ = _resolve_ext_and_format(content_type, file_name)
    audio_s3_key = f"raw-audio/{recipe_id}.{ext}"
    now = _utc_now_iso()

    item: dict[str, Any] = {
        "PK": f"FAMILY#{family_id}",
        "SK": f"RECIPE#{recipe_id}",
        "GSI1PK": f"FAMILY#{family_id}",
        "GSI1SK": f"{now}#{recipe_id}",
        "recipeId": recipe_id,
        "familyId": family_id,
        "status": "AWAITING_UPLOAD",
        "title": title_hint,
        "speakerName": speaker_name,
        "languageMode": language_mode,
        "audioS3Key": audio_s3_key,
        "audioMimeType": base_mime,
        "transcribeJobName": f"andaaz-{recipe_id}",
        "transcriptS3Key": None,
        "rawTranscript": None,
        "structuredRecipe": None,
        "errorMessage": None,
        "createdAt": now,
        "updatedAt": now,
    }
    table.put_item(Item=item)
    table.put_item(
        Item={
            "PK": f"LOOKUP#{recipe_id}",
            "SK": "POINTER",
            "familyId": family_id,
            "recipeId": recipe_id,
            "createdAt": now,
        }
    )

    upload_url = s3_client.generate_presigned_url(
        ClientMethod="put_object",
        Params={
            "Bucket": bucket,
            "Key": audio_s3_key,
            "ContentType": base_mime,
        },
        ExpiresIn=900,  # 15 minutes
    )

    return (
        201,
        {
            "recipeId": recipe_id,
            "uploadUrl": upload_url,
            "audioS3Key": audio_s3_key,
            "contentType": base_mime,
        },
        recipe_id,
    )


def _handle_start_process(
    recipe_id: str,
    event: dict[str, Any],
    s3_client: Any,
    transcribe_client: Any,
    table: Any,
    bucket: str,
) -> tuple[int, dict[str, Any], str]:
    body = _parse_body(event)
    family_id = str(body.get("familyId") or DEFAULT_FAMILY_ID).strip()
    requested_lang = str(body.get("languageMode") or "").strip()

    resp = table.get_item(Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"})
    item = resp.get("Item")
    if not item:
        return 404, {"error": f"Recipe {recipe_id} not found for family {family_id}."}, recipe_id

    audio_s3_key = item["audioS3Key"]
    try:
        head = s3_client.head_object(Bucket=bucket, Key=audio_s3_key)
        if head.get("ContentLength", 0) <= 0:
            return 400, {"error": "Uploaded audio file is empty (0 bytes)."}, recipe_id
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code", "")
        if code in ("404", "NoSuchKey", "NotFound"):
            return 400, {"error": "Audio object not yet uploaded to S3."}, recipe_id
        raise

    language_mode = (
        requested_lang
        if requested_lang in SUPPORTED_LANGUAGES
        else item.get("languageMode", "en-IN")
    )
    job_name = f"andaaz-{recipe_id}"
    _, media_format = _resolve_ext_and_format(
        item.get("audioMimeType", "audio/webm"), audio_s3_key
    )

    transcribe_kwargs: dict[str, Any] = {
        "TranscriptionJobName": job_name,
        "Media": {"MediaFileUri": f"s3://{bucket}/{audio_s3_key}"},
        "MediaFormat": media_format,
        "OutputBucketName": bucket,
        "OutputKey": f"transcripts/{recipe_id}.json",
    }
    if language_mode == "auto":
        transcribe_kwargs["IdentifyMultipleLanguages"] = True
        transcribe_kwargs["LanguageOptions"] = ["en-IN", "ta-IN", "hi-IN"]
    else:
        transcribe_kwargs["LanguageCode"] = language_mode

    try:
        transcribe_client.start_transcription_job(**transcribe_kwargs)
    except ClientError as exc:
        # Handle idempotent retry if job already started
        if exc.response.get("Error", {}).get("Code") != "ConflictException":
            raise

    now = _utc_now_iso()
    table.update_item(
        Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"},
        UpdateExpression=(
            "SET #status = :transcribing, languageMode = :lang, "
            "transcribeJobName = :job, errorMessage = :none, updatedAt = :now"
        ),
        ExpressionAttributeNames={"#status": "status"},
        ExpressionAttributeValues={
            ":transcribing": "TRANSCRIBING",
            ":lang": language_mode,
            ":job": job_name,
            ":none": None,
            ":now": now,
        },
    )

    return 202, {"recipeId": recipe_id, "status": "TRANSCRIBING"}, recipe_id


def _maybe_trigger_transcribe_fallback(
    item: dict[str, Any],
    transcribe_client: Any,
    lambda_client: Any,
    table: Any,
) -> dict[str, Any]:
    """If TRANSCRIBING >15s, poll Transcribe directly and invoke processor if COMPLETED."""
    if item.get("status") != "TRANSCRIBING":
        return item

    updated_at_str = item.get("updatedAt")
    if not updated_at_str:
        return item

    try:
        updated_dt = datetime.fromisoformat(updated_at_str.replace("Z", "+00:00"))
    except ValueError:
        return item

    age_seconds = (_utc_now() - updated_dt).total_seconds()
    if age_seconds <= 15:
        return item

    job_name = item.get("transcribeJobName") or f"andaaz-{item['recipeId']}"
    try:
        job = transcribe_client.get_transcription_job(TranscriptionJobName=job_name)[
            "TranscriptionJob"
        ]
    except ClientError:
        return item

    job_status = job.get("TranscriptionJobStatus")
    processor_fn = os.environ.get("PROCESSOR_FUNCTION_NAME")

    if job_status == "COMPLETED" and processor_fn:
        lambda_client.invoke(
            FunctionName=processor_fn,
            InvocationType="Event",
            Payload=json.dumps(
                {
                    "recipeId": item["recipeId"],
                    "familyId": item["familyId"],
                    "transcribeJobName": job_name,
                    "jobStatus": "COMPLETED",
                }
            ).encode("utf-8"),
        )
    elif job_status == "FAILED":
        err = job.get("FailureReason") or "Amazon Transcribe job failed."
        now = _utc_now_iso()
        table.update_item(
            Key={"PK": item["PK"], "SK": item["SK"]},
            UpdateExpression="SET #status = :failed, errorMessage = :err, updatedAt = :now",
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":failed": "FAILED",
                ":err": err,
                ":now": now,
            },
        )
        item["status"] = "FAILED"
        item["errorMessage"] = err
        item["updatedAt"] = now

    return item


def _clean_recipe_record(item: dict[str, Any]) -> dict[str, Any]:
    return {
        k: v
        for k, v in item.items()
        if k not in ("PK", "SK", "GSI1PK", "GSI1SK")
    }


def _handle_get_recipe(
    recipe_id: str,
    family_id: str,
    s3_client: Any,
    transcribe_client: Any,
    lambda_client: Any,
    table: Any,
    bucket: str,
) -> tuple[int, dict[str, Any], str]:
    resp = table.get_item(Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"})
    item = resp.get("Item")
    if not item:
        return 404, {"error": f"Recipe {recipe_id} not found."}, recipe_id

    item = _maybe_trigger_transcribe_fallback(
        item, transcribe_client, lambda_client, table
    )

    audio_playback_url: Optional[str] = None
    audio_key = item.get("audioS3Key")
    if audio_key and item.get("status") != "AWAITING_UPLOAD":
        audio_playback_url = s3_client.generate_presigned_url(
            ClientMethod="get_object",
            Params={"Bucket": bucket, "Key": audio_key},
            ExpiresIn=3600,  # 60 minutes
        )

    cleaned = _clean_recipe_record(item)
    cleaned["audioPlaybackUrl"] = audio_playback_url
    return 200, cleaned, recipe_id


def _handle_list_recipes(
    family_id: str, limit: int, table: Any
) -> tuple[int, dict[str, Any], None]:
    safe_limit = max(1, min(limit, 50))
    resp = table.query(
        IndexName="GSI1-ByCreatedAt",
        KeyConditionExpression=Key("GSI1PK").eq(f"FAMILY#{family_id}"),
        ScanIndexForward=False,
        Limit=safe_limit,
    )
    items = []
    for raw in resp.get("Items", []):
        structured = raw.get("structuredRecipe") or {}
        items.append(
            {
                "recipeId": raw.get("recipeId"),
                "familyId": raw.get("familyId"),
                "status": raw.get("status"),
                "title": raw.get("title") or structured.get("dishName") or "Untitled Family Recipe",
                "speakerName": raw.get("speakerName") or "Family Elder",
                "languageMode": raw.get("languageMode", "en-IN"),
                "dishName": structured.get("dishName"),
                "summary": structured.get("summary"),
                "ingredientCount": len(structured.get("ingredients", [])) if structured else 0,
                "stepCount": len(structured.get("steps", [])) if structured else 0,
                "createdAt": raw.get("createdAt"),
                "updatedAt": raw.get("updatedAt"),
            }
        )
    return 200, {"items": items}, None


def _handle_delete_recipe(
    recipe_id: str,
    family_id: str,
    s3_client: Any,
    table: Any,
    bucket: str,
) -> tuple[int, dict[str, Any], str]:
    resp = table.get_item(Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"})
    item = resp.get("Item")
    if not item:
        return 404, {"error": f"Recipe {recipe_id} not found."}, recipe_id

    for key in (item.get("audioS3Key"), item.get("transcriptS3Key")):
        if key:
            try:
                s3_client.delete_object(Bucket=bucket, Key=key)
            except ClientError:
                pass

    for prefix in (f"raw-audio/{recipe_id}-clarify-", f"transcripts/{recipe_id}-clarify-"):
        try:
            listed = s3_client.list_objects_v2(Bucket=bucket, Prefix=prefix)
            for obj in listed.get("Contents", []):
                if obj.get("Key"):
                    s3_client.delete_object(Bucket=bucket, Key=obj["Key"])
        except ClientError:
            pass

    table.delete_item(Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"})
    table.delete_item(Key={"PK": f"LOOKUP#{recipe_id}", "SK": "POINTER"})
    return 200, {"deleted": True, "recipeId": recipe_id}, recipe_id


def _handle_create_clarify_upload_url(
    recipe_id: str,
    event: dict[str, Any],
    s3_client: Any,
    table: Any,
    bucket: str,
) -> tuple[int, dict[str, Any], str]:
    body = _parse_body(event)
    family_id = str(body.get("familyId") or DEFAULT_FAMILY_ID).strip()
    file_name = str(body.get("fileName") or "clarification.webm").strip()
    content_type = str(body.get("contentType") or "").strip()
    file_size_bytes = int(body.get("fileSizeBytes") or 0)

    base_mime = _normalize_mime(content_type)
    if not base_mime.startswith("audio/"):
        return 400, {"error": "Only audio/* uploads are permitted for clarifications."}, recipe_id
    if file_size_bytes <= 0 or file_size_bytes > MAX_AUDIO_BYTES:
        return 400, {"error": f"fileSizeBytes must be between 1 and {MAX_AUDIO_BYTES} bytes."}, recipe_id

    resp = table.get_item(Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"})
    if not resp.get("Item"):
        return 404, {"error": f"Recipe {recipe_id} not found for family {family_id}."}, recipe_id

    clarification_id = _generate_ulid()[:10]
    ext, _ = _resolve_ext_and_format(content_type, file_name)
    clarify_s3_key = f"raw-audio/{recipe_id}-clarify-{clarification_id}.{ext}"

    upload_url = s3_client.generate_presigned_url(
        ClientMethod="put_object",
        Params={
            "Bucket": bucket,
            "Key": clarify_s3_key,
            "ContentType": base_mime,
        },
        ExpiresIn=900,
    )

    return (
        201,
        {
            "recipeId": recipe_id,
            "clarificationId": clarification_id,
            "uploadUrl": upload_url,
            "audioS3Key": clarify_s3_key,
            "contentType": base_mime,
        },
        recipe_id,
    )


def _handle_start_clarify_process(
    recipe_id: str,
    event: dict[str, Any],
    s3_client: Any,
    transcribe_client: Any,
    table: Any,
    bucket: str,
) -> tuple[int, dict[str, Any], str]:
    body = _parse_body(event)
    family_id = str(body.get("familyId") or DEFAULT_FAMILY_ID).strip()
    clarification_id = str(body.get("clarificationId") or "").strip()
    clarify_s3_key = str(body.get("audioS3Key") or "").strip()
    requested_lang = str(body.get("languageMode") or "").strip()
    content_type = str(body.get("contentType") or "audio/webm").strip()

    if not clarification_id or not clarify_s3_key.startswith(f"raw-audio/{recipe_id}-clarify-"):
        return 400, {"error": "Invalid clarificationId or audioS3Key."}, recipe_id

    resp = table.get_item(Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"})
    item = resp.get("Item")
    if not item:
        return 404, {"error": f"Recipe {recipe_id} not found for family {family_id}."}, recipe_id

    try:
        head = s3_client.head_object(Bucket=bucket, Key=clarify_s3_key)
        if head.get("ContentLength", 0) <= 0:
            return 400, {"error": "Clarification audio file is empty (0 bytes)."}, recipe_id
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code", "")
        if code in ("404", "NoSuchKey", "NotFound"):
            return 400, {"error": "Clarification audio not yet uploaded to S3."}, recipe_id
        raise

    language_mode = (
        requested_lang
        if requested_lang in SUPPORTED_LANGUAGES
        else item.get("languageMode", "en-IN")
    )
    job_name = f"andaaz-clarify-{recipe_id}-{clarification_id}"
    _, media_format = _resolve_ext_and_format(content_type, clarify_s3_key)

    transcribe_kwargs: dict[str, Any] = {
        "TranscriptionJobName": job_name,
        "Media": {"MediaFileUri": f"s3://{bucket}/{clarify_s3_key}"},
        "MediaFormat": media_format,
        "OutputBucketName": bucket,
        "OutputKey": f"transcripts/{recipe_id}-clarify-{clarification_id}.json",
    }
    if language_mode == "auto":
        transcribe_kwargs["IdentifyMultipleLanguages"] = True
        transcribe_kwargs["LanguageOptions"] = ["en-IN", "ta-IN", "hi-IN"]
    else:
        transcribe_kwargs["LanguageCode"] = language_mode

    try:
        transcribe_client.start_transcription_job(**transcribe_kwargs)
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") != "ConflictException":
            raise

    now = _utc_now_iso()
    table.update_item(
        Key={"PK": f"FAMILY#{family_id}", "SK": f"RECIPE#{recipe_id}"},
        UpdateExpression=(
            "SET #status = :transcribing, transcribeJobName = :job, "
            "errorMessage = :none, updatedAt = :now"
        ),
        ExpressionAttributeNames={"#status": "status"},
        ExpressionAttributeValues={
            ":transcribing": "TRANSCRIBING",
            ":job": job_name,
            ":none": None,
            ":now": now,
        },
    )

    return 202, {"recipeId": recipe_id, "clarificationId": clarification_id, "status": "TRANSCRIBING"}, recipe_id


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    start = time.monotonic()
    http_ctx = event.get("requestContext", {}).get("http", {})
    method = (http_ctx.get("method") or event.get("httpMethod") or "GET").upper()
    raw_path = http_ctx.get("path") or event.get("rawPath") or event.get("path") or "/"
    route_label = f"{method} {raw_path}"

    if method == "OPTIONS":
        return _response(200, {"ok": True})

    if method == "GET" and raw_path == "/health":
        latency = int((time.monotonic() - start) * 1000)
        _log_structured("INFO", "Health check", route_label, latency_ms=latency, status_code=200)
        return _response(200, {"ok": True, "service": "andaaz-se-api"})

    bucket = os.environ["MEDIA_BUCKET"]
    table_name = os.environ["RECIPES_TABLE"]
    s3_client, transcribe_client, lambda_client, ddb = _get_clients()
    table = ddb.Table(table_name)

    query_params = event.get("queryStringParameters") or {}
    path_params = event.get("pathParameters") or {}
    family_id = str(query_params.get("familyId") or DEFAULT_FAMILY_ID).strip()

    recipe_id_for_log: Optional[str] = path_params.get("recipeId")

    try:
        if method == "POST" and raw_path == "/recipes/upload-url":
            status, payload, rid = _handle_create_upload_url(event, s3_client, table, bucket)
            recipe_id_for_log = rid
        elif method == "POST" and raw_path.endswith("/clarify-url"):
            rid = path_params.get("recipeId") or raw_path.strip("/").split("/")[1]
            status, payload, recipe_id_for_log = _handle_create_clarify_upload_url(
                rid, event, s3_client, table, bucket
            )
        elif method == "POST" and raw_path.endswith("/clarify"):
            rid = path_params.get("recipeId") or raw_path.strip("/").split("/")[1]
            status, payload, recipe_id_for_log = _handle_start_clarify_process(
                rid, event, s3_client, transcribe_client, table, bucket
            )
        elif method == "POST" and raw_path.endswith("/process"):
            rid = path_params.get("recipeId") or raw_path.strip("/").split("/")[1]
            status, payload, recipe_id_for_log = _handle_start_process(
                rid, event, s3_client, transcribe_client, table, bucket
            )
        elif method == "GET" and raw_path == "/recipes":
            limit = int(query_params.get("limit") or 20)
            status, payload, _ = _handle_list_recipes(family_id, limit, table)
        elif method == "GET" and raw_path.startswith("/recipes/"):
            rid = path_params.get("recipeId") or raw_path.strip("/").split("/")[-1]
            status, payload, recipe_id_for_log = _handle_get_recipe(
                rid, family_id, s3_client, transcribe_client, lambda_client, table, bucket
            )
        elif method == "DELETE" and raw_path.startswith("/recipes/"):
            rid = path_params.get("recipeId") or raw_path.strip("/").split("/")[-1]
            status, payload, recipe_id_for_log = _handle_delete_recipe(
                rid, family_id, s3_client, table, bucket
            )
        else:
            status, payload = 404, {"error": f"Route not found: {route_label}"}

        latency = int((time.monotonic() - start) * 1000)
        _log_structured(
            "INFO",
            "Request handled",
            route_label,
            recipe_id=recipe_id_for_log,
            latency_ms=latency,
            status_code=status,
        )
        return _response(status, payload)

    except ValueError as exc:
        latency = int((time.monotonic() - start) * 1000)
        _log_structured(
            "ERROR",
            f"Validation error: {exc}",
            route_label,
            recipe_id=recipe_id_for_log,
            latency_ms=latency,
            status_code=400,
        )
        return _response(400, {"error": str(exc)})
    except Exception as exc:
        latency = int((time.monotonic() - start) * 1000)
        _log_structured(
            "ERROR",
            f"Unhandled error: {exc}",
            route_label,
            recipe_id=recipe_id_for_log,
            latency_ms=latency,
            status_code=500,
        )
        return _response(500, {"error": "Internal server error"})
