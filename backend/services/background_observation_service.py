import logging
import os
from threading import BoundedSemaphore
from types import SimpleNamespace
from uuid import UUID

logger = logging.getLogger(__name__)
_slots = BoundedSemaphore(1)

def run_background_observations(client, user_id, patient_id, document_id):
    if not os.environ.get('HEALTHSPHERE_ANALYTICS_SERVER_KEY', '').strip():
        return
    with _slots:
        try:
            from backend.api.analytics import extract
            extract(UUID(patient_id), UUID(document_id), {'client': client, 'user': SimpleNamespace(id=user_id)})
        except Exception:
            logger.warning('Background observation extraction did not complete')
