import logging

from threading import BoundedSemaphore
from fastapi import HTTPException

from backend.services.rag_service import (
    index_patient_document,
)


logger = logging.getLogger(__name__)

# Limit resource-intensive indexing within this process.
_indexing_slots = BoundedSemaphore(value=1)


def run_background_indexing(
    client,
    user_id: str,
    patient_id: str,
    document_id: str,
) -> None:
    """
    Index a successfully uploaded document after
    the HTTP upload response has been sent.
    """

    with _indexing_slots:

        try:
            logger.info(
                "Background indexing started | Document: %s",
                document_id,
            )

            result = index_patient_document(
                client=client,
                user_id=user_id,
                patient_id=patient_id,
                document_id=document_id,
            )

            logger.info(
                "Background indexing finished | "
                "Document: %s | Status: %s",
                document_id,
                result.get("status"),
            )

        except HTTPException as exc:

            if exc.status_code in (404, 409):
                logger.info(
                    "Background indexing skipped | "
                    "Document: %s | HTTP status: %s",
                    document_id,
                    exc.status_code,
                )
            else:
                logger.warning(
                    "Background indexing rejected | "
                    "Document: %s | HTTP status: %s",
                    document_id,
                    exc.status_code,
                )

        except Exception:
            logger.exception(
                "Background indexing failed | Document: %s",
                document_id,
            )
