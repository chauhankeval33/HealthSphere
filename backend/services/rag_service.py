
import logging
from datetime import datetime, timezone

from fastapi import HTTPException

from backend.config import (
    INDEXING_CLAIM_TIMEOUT_SECONDS,
)

from backend.services.document_processor import (
    process_pdf,
    process_image,
)

from backend.services.text_chunker import chunk_text

from backend.services.document_readiness_service import (
    get_document_readiness,
)

from backend.services.embedding_service import (
    embed_document_chunks,
)


logger = logging.getLogger(__name__)

BUCKET_NAME = "healthsphere-reports"

IMAGE_MIME_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
}


def _index_patient_document_content(
    client,
    user_id: str,
    patient_id: str,
    document_id: str,
    indexing_attempt: int,
) -> dict:
    """
    Extract document content, generate chunks and embeddings,
    and store them in Supabase for RAG retrieval.

    PDFs use native extraction with OCR fallback.
    Images use Tesseract OCR.
    """

    try:
        # 1. Verify document ownership.
        response = (
            client.table("healthsphere_documents")
            .select(
                "id, patient_id, owner_id, storage_path, "
                "file_name, mime_type"
            )
            .eq("id", document_id)
            .eq("patient_id", patient_id)
            .eq("owner_id", user_id)
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=404,
                detail="Document not found",
            )

        document = response.data[0]
        mime_type = document["mime_type"]

        # 2. Download document from private Storage.
        file_content = client.storage.from_(
            BUCKET_NAME
        ).download(document["storage_path"])

        # 3. Extract searchable text.
        if mime_type == "application/pdf":

            result = process_pdf(file_content)

            if not result["has_text"]:
                raise ValueError(
                    "PDF contains no extractable text"
                )

            extracted_text = result["extracted_text"]

            metadata = {
                "file_name": document["file_name"],
                "document_type": "pdf",
                "total_pages": result["total_pages"],
                "ocr_status": result["ocr_status"],
                "ocr_pages": result["ocr_pages"],
            }

        elif mime_type in IMAGE_MIME_TYPES:

            image_result = process_image(
                file_content=file_content,
                mime_type=mime_type,
            )

            if not image_result["has_text"]:
                raise ValueError(
                    "Image contains no extractable text"
                )

            extracted_text = image_result[
                "extracted_text"
            ]

            metadata = {
                "file_name": document["file_name"],
                "document_type": "image",
                "image_format": image_result["format"],
                "ocr_source": "tesseract",
                "ocr_status": image_result["ocr_status"],
            }

        else:
            raise ValueError(
                "Unsupported document type"
            )

        # 4. Split extracted text into chunks.
        chunks = chunk_text(
            extracted_text,
            chunk_size=1200,
            overlap=200,
        )

        if not chunks:
            raise ValueError(
                "No searchable text chunks were generated"
            )

        # 5. Generate embeddings.
        embedded_chunks = embed_document_chunks(chunks)

        if not embedded_chunks:
            raise ValueError(
                "Unable to generate document embeddings"
            )

        # 6. Prepare database records.
        records = []

        for chunk in embedded_chunks:
            records.append({
                "owner_id": user_id,
                "patient_id": patient_id,
                "document_id": document_id,
                "chunk_index": chunk["chunk_index"],
                "content": chunk["content"],
                "embedding": chunk["embedding"],
                "metadata": metadata,
            })

        # 7. Atomically replace chunks and complete indexing.
        rpc_chunks = [
            {
                "chunk_index": record["chunk_index"],
                "content": record["content"],
                "embedding": record["embedding"],
                "metadata": record["metadata"],
            }
            for record in records
        ]

        committed = client.rpc(
            "commit_healthsphere_document_index",
            {
                "p_patient_id": patient_id,
                "p_document_id": document_id,
                "p_attempt": indexing_attempt,
                "p_chunks": rpc_chunks,
            },
        ).execute()

        result = committed.data

        if (
            not isinstance(result, dict)
            or result.get("status") != "indexed"
            or result.get("total_chunks") != len(records)
        ):
            raise RuntimeError(
                "Unexpected indexing commit response"
            )

        result["extraction_method"] = (
            "native_text_with_ocr_fallback"
            if mime_type == "application/pdf"
            else "tesseract_ocr"
        )

        return result

    except HTTPException:
        raise

    except ValueError:
        raise

    except Exception as exc:
        logger.exception(
            "HealthSphere document indexing failed"
        )

        raise RuntimeError(
            "Unable to index patient document"
        ) from exc



def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _is_indexing_claim_expired(
    started_at: str,
) -> bool:
    """
    Determine whether an existing indexing claim
    has exceeded the configured timeout.
    """
    try:
        started = datetime.fromisoformat(
            started_at.replace("Z", "+00:00")
        )

        if started.tzinfo is None:
            raise ValueError(
                "Indexing timestamp must include timezone"
            )

        age_seconds = (
            datetime.now(timezone.utc) - started
        ).total_seconds()

        return (
            age_seconds >= INDEXING_CLAIM_TIMEOUT_SECONDS
        )

    except (ValueError, TypeError, AttributeError):
        logger.warning(
            "Invalid indexing claim timestamp"
        )

        # Fail safely: do not reclaim an invalid timestamp.
        return False


def index_patient_document(
    client,
    user_id: str,
    patient_id: str,
    document_id: str,
) -> dict:
    """
    Manage indexing state and prevent concurrent indexing.
    """

    def document_query():
        return (
            client.table("healthsphere_documents")
            .select("*")
            .eq("id", document_id)
            .eq("patient_id", patient_id)
            .eq("owner_id", user_id)
        )

    def update_query(values):
        return (
            client.table("healthsphere_documents")
            .update(values)
            .eq("id", document_id)
            .eq("patient_id", patient_id)
            .eq("owner_id", user_id)
        )

    response = document_query().execute()

    if not response.data:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    document = response.data[0]

    readiness = get_document_readiness(
        client=client,
        patient_id=patient_id,
        document_id=document_id,
    )

    if readiness is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    attempts = document.get("indexing_attempts") or 0

    previous_started_at = document.get(
        "indexing_started_at"
    )

    # Reject mismatched snapshots before claiming work.
    if (
        readiness["indexing_attempts"] != attempts
        or readiness["indexing_started_at"]
        != previous_started_at
        or readiness["processing_status"]
        != document.get("processing_status")
        or readiness["indexed_at"]
        != document.get("indexed_at")
    ):
        raise HTTPException(
            status_code=409,
            detail=(
                "Document indexing state changed. "
                "Please retry."
            ),
        )

    # Reuse a structurally valid completed index.
    if readiness["ready_for_chat"]:
        return {
            "message": "Document is already indexed",
            "document_id": document_id,
            "patient_id": patient_id,
            "file_name": readiness["file_name"],
            "total_chunks": readiness["total_chunks"],
            "embedding_dimensions": 768,
            "status": "indexed",
        }

    # Prevent duplicate work while a claim is active.
    if readiness["indexing_status"] == "indexing":
        raise HTTPException(
            status_code=409,
            detail="Document indexing is already in progress",
        )

    if not readiness["can_retry"]:
        raise HTTPException(
            status_code=409,
            detail="Document is not eligible for indexing",
        )

    recovering_expired_claim = (
        previous_started_at is not None
        and readiness["indexing_status"]
        == "recovery_required"
    )

    started_at = _utc_now()

    # Atomic conditional update: only one request can claim
    # the current indexing attempt.
    claim_query = (
        update_query({
            "processing_status": "processing",
            "indexing_started_at": started_at,
            "indexing_attempts": attempts + 1,
            "indexing_error": None,
        })
        .eq("indexing_attempts", attempts)
    )

    if previous_started_at is None:
        claim_query = claim_query.is_(
            "indexing_started_at",
            "null",
        )
    else:
        claim_query = claim_query.eq(
            "indexing_started_at",
            previous_started_at,
        )

    claimed = claim_query.execute()

    if not claimed.data:
        raise HTTPException(
            status_code=409,
            detail="Another indexing request is active",
        )

    if recovering_expired_claim:
        logger.info(
            "Recovered expired indexing claim | "
            "Document: %s | Previous attempt: %s | "
            "New attempt: %s",
            document_id,
            attempts,
            attempts + 1,
        )

    try:
        result = _index_patient_document_content(
            client=client,
            user_id=user_id,
            patient_id=patient_id,
            document_id=document_id,
            indexing_attempt=attempts + 1,
        )

        return result

    except Exception:
        try:
            (
                update_query({
                    "processing_status": "failed",
                    "indexing_started_at": None,
                    "indexing_error": (
                        "Document indexing failed. "
                        "Please retry."
                    ),
                })
                .eq("indexing_attempts", attempts + 1)
                .eq("indexing_started_at", started_at)
                .execute()
            )

        except Exception:
            logger.exception(
                "Unable to save document indexing failure status"
            )

        raise
