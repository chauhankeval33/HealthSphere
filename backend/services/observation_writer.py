"""Privileged client used only for the observation RPC; never attach user JWTs."""
import os
from supabase import create_client


def server_client():
    key = os.environ.get('HEALTHSPHERE_ANALYTICS_SERVER_KEY', '').strip()
    url = os.environ.get('SUPABASE_URL', '').strip()
    if not key or not url:
        raise RuntimeError('Analytics server credentials unavailable')
    return create_client(url, key)

def claim(owner, patient, document):
    return server_client().rpc('claim_healthsphere_observation_attempt', scope(owner, patient, document)).execute().data

def scope(owner, patient, document):
    return {'p_owner_id': owner, 'p_patient_id': patient, 'p_document_id': document}

def fail(owner, patient, document, attempt):
    return server_client().rpc('fail_healthsphere_observation_attempt', {**scope(owner, patient, document), 'p_attempt': attempt}).execute().data

def save_observations(owner, patient, document, status, rows, profile, storage_path, attempt):
    return server_client().rpc('finish_healthsphere_observation_attempt', {
        'p_attempt': attempt,
        'p_owner_id': owner, 'p_patient_id': patient, 'p_document_id': document,
        'p_status': status, 'p_rows': rows,
        'p_expected_name': profile['full_name'],
        'p_expected_dob': profile['date_of_birth'],
        'p_storage_path': storage_path,
    }).execute().data
