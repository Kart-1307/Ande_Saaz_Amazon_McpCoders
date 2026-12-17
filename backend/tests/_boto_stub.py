"""Install minimal boto3/botocore stubs in sys.modules when boto3 is absent locally."""

from __future__ import annotations

import sys
import types
from unittest.mock import MagicMock


def ensure_boto_available() -> None:
    try:
        import boto3  # noqa: F401
        import botocore.exceptions  # noqa: F401
        return
    except ModuleNotFoundError:
        pass

    botocore_mod = types.ModuleType("botocore")
    botocore_exc = types.ModuleType("botocore.exceptions")

    class ClientError(Exception):
        def __init__(self, error_response: dict, operation_name: str = "Op"):
            super().__init__(str(error_response))
            self.response = error_response
            self.operation_name = operation_name

    botocore_exc.ClientError = ClientError  # type: ignore[attr-defined]
    botocore_mod.exceptions = botocore_exc  # type: ignore[attr-defined]

    boto3_mod = types.ModuleType("boto3")
    boto3_mod.client = MagicMock()  # type: ignore[attr-defined]
    boto3_mod.resource = MagicMock()  # type: ignore[attr-defined]

    ddb_mod = types.ModuleType("boto3.dynamodb")
    ddb_cond_mod = types.ModuleType("boto3.dynamodb.conditions")

    class _KeyExpr:
        def __init__(self, name: str):
            self.name = name

        def eq(self, value: object) -> tuple[str, object]:
            return (self.name, value)

    ddb_cond_mod.Key = _KeyExpr  # type: ignore[attr-defined]
    ddb_mod.conditions = ddb_cond_mod  # type: ignore[attr-defined]
    boto3_mod.dynamodb = ddb_mod  # type: ignore[attr-defined]

    sys.modules["botocore"] = botocore_mod
    sys.modules["botocore.exceptions"] = botocore_exc
    sys.modules["boto3"] = boto3_mod
    sys.modules["boto3.dynamodb"] = ddb_mod
    sys.modules["boto3.dynamodb.conditions"] = ddb_cond_mod
