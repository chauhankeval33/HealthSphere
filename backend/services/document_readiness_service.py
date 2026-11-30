import logging
from typing import Optional

from backend.config import (
    INDEXING_CLAIM_TIMEOUT_SECONDS,
)


logger = logging.getLogger(__name__)


READINESS_RPC_NAME = (
    "get_healthsphere_document_readiness"
)


VALID_INDEXING_STATUSES = {
    "pending",
    "indexing",
    "indexed",
    "failed",
    "recovery_required",
    "not_indexed",
}


REQUIRED_READINESS_FIELDS = {
    "id",
    "patient_id",
    "file_name",
    "mime_type",
    "file_size",
    "processing_status",
    "created_at",
    "indexing_status",
    "indexed",
    "ready_for_chat",
    "can_retry",
    "total_chunks",
    "total_embeddings",
    "indexing_attempts",
    "indexing_started_at",
    "indexed_at",
    "indexing_error",
}


def _fetch_document_readiness(
    client,
    patient_id: str,
    document_id: Optional[str] = None,
) -> list[dict]:
    """
    Retrieve document readiness using the authenticated
    Supabase client and shared database RPC.

    Ownership enforcement is performed by the RPC
    and the database row-level security policies.
    """

    try:
        response = client.rpc(
            READINESS_RPC_NAME,
            {
                "p_patient_id": str(patient_id),
                "p_document_id": (
                    str(document_id)
                    if document_id is not None
                    else None
                ),
                "p_timeout_seconds": (
                    INDEXING_CLAIM_TIMEOUT_SECONDS
                ),
            },
        ).execute()

        rows = response.data

        if not isinstance(rows, list):
            raise RuntimeError(
                "Invalid readiness RPC response"
            )

        for row in rows:
            if not isinstance(row, dict):
                raise RuntimeError(
                    "Invalid document readiness record"
                )

            if not REQUIRED_READINESS_FIELDS.issubset(row):
                raise RuntimeError(
                    "Incomplete document readiness record"
                )

            if (
                row["indexing_status"]
                not in VALID_INDEXING_STATUSES
            ):
                raise RuntimeError(
                    "Unknown document indexing status"
                )

            if str(row["patient_id"]) != str(patient_id):
                raise RuntimeError(
                    "Unexpected patient in readiness response"
                )

            if (
                document_id is not None
                and str(row["id"]) != str(document_id)
            ):
                raise RuntimeError(
                    "Unexpected document in readiness response"
                )

            for field in (
                "indexed",
                "ready_for_chat",
                "can_retry",
            ):
                if type(row[field]) is not bool:
                    raise RuntimeError(
                        "Invalid readiness boolean field"
                    )

            expected_ready = (
                row["indexing_status"] == "indexed"
            )

            expected_retry = (
                row["indexing_status"]
                not in {"indexed", "indexing"}
            )

            if (
                row["indexed"] != expected_ready
                or row["ready_for_chat"] != expected_ready
                or row["can_retry"] != expected_retry
            ):
                raise RuntimeError(
                    "Inconsistent document readiness flags"
                )

        return rows

    except Exception as exc:
        logger.exception(
            "Document readiness retrieval failed | "
            "Patient: %s | Document: %s",
            patient_id,
            document_id,
        )

        raise RuntimeError(
            "Unable to retrieve document readiness"
        ) from exc


def list_document_readiness(
    client,
    patient_id: str,
) -> list[dict]:
    """
    Retrieve readiness for all accessible documents
    belonging to the specified patient.
    """

    return _fetch_document_readiness(
        client=client,
        patient_id=patient_id,
    )


def get_document_readiness(
    client,
    patient_id: str,
    document_id: str,
) -> Optional[dict]:
    """
    Retrieve readiness for one accessible document.

    Returns None when the document does not exist
    or is not accessible to the authenticated user.
    """

    rows = _fetch_document_readiness(
        client=client,
        patient_id=patient_id,
        document_id=document_id,
    )

    if not rows:
        return None

    if len(rows) != 1:
        raise RuntimeError(
            "Unexpected number of readiness records"
        )

    return rows[0]
