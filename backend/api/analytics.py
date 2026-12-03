from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from backend.dependencies import get_current_user
from backend.services.document_processor import process_pdf, process_image
from backend.services.document_service import BUCKET_NAME
from backend.services.patient_identity_service import identity_status
from backend.services.observation_service import extract_rows
from backend.services.observation_writer import save_observations, claim, fail
import os

router=APIRouter(prefix='/api/patients/{patient_id}',tags=['Analytics'])

def patient_context(patient_id, context):
    client=context['client']; owner=str(context['user'].id); pid=str(patient_id)
    rows=client.table('healthsphere_patients').select('full_name,date_of_birth').eq('id',pid).eq('owner_id',owner).limit(1).execute().data
    if not rows: raise HTTPException(404,'Patient not found')
    return client,owner,pid,rows[0]

@router.post('/documents/{document_id}/extract-observations')
def extract(patient_id: UUID, document_id: UUID, context=Depends(get_current_user)):
    c,u,p,patient=patient_context(patient_id,context); d=str(document_id)
    docs=c.table('healthsphere_documents').select('storage_path,mime_type').eq('id',d).eq('patient_id',p).eq('owner_id',u).limit(1).execute().data
    if not docs: raise HTTPException(404,'Document not found')
    doc=docs[0]
    if not os.environ.get('HEALTHSPHERE_ANALYTICS_SERVER_KEY', '').strip():
        raise HTTPException(503, 'Analytics writes are not configured')
    if not doc['storage_path'].startswith(f'{u}/{p}/'):
        raise HTTPException(409, 'Document storage path mismatch')
    try:
        attempt=claim(u,p,d)
    except Exception:
        raise HTTPException(409,'Unable to claim extraction') from None
    if attempt is None:
        existing=status(patient_id,document_id,context)
        return {'status':existing['status'],'already_claimed_or_finished':True}
    try:
        data=c.storage.from_(BUCKET_NAME).download(doc['storage_path'])
        if doc['mime_type']=='application/pdf':
            parsed=process_pdf(data); pages=parsed['pages']
        elif doc['mime_type'] in {'image/jpeg','image/png','image/webp'}:
            parsed=process_image(data, doc['mime_type']); pages=[{'page':1,'text':parsed['extracted_text']}]
        else: raise ValueError('Unsupported file')
        identity=identity_status(parsed['extracted_text'],patient)
        rows=extract_rows(pages) if identity=='matched' else []
        extraction_result='completed' if rows else ('identity_conflict' if identity=='conflict' else 'review_required')
        count=save_observations(u,p,d,extraction_result,[r.model_dump(mode='json') for r in rows],patient,doc['storage_path'],attempt)
        return {'status':extraction_result,'identity_status':identity,'total_observations':count}
    except Exception:
        try:
            fail(u,p,d,attempt)
        except Exception:
            pass  # Expired claims can be recovered.
        raise HTTPException(502,'Unable to extract or save observations') from None

@router.get('/documents/{document_id}/extraction-status')
def status(patient_id: UUID,document_id: UUID,context=Depends(get_current_user)):
    c,u,p,_=patient_context(patient_id,context)
    d=str(document_id)
    if not c.table('healthsphere_documents').select('id').eq('id',d).eq('patient_id',p).eq('owner_id',u).limit(1).execute().data: raise HTTPException(404,'Document not found')
    rows=c.table('healthsphere_observation_extractions').select('*').eq('document_id',d).eq('patient_id',p).eq('owner_id',u).execute().data
    return rows[0] if rows else {'status':'pending'}

@router.get('/analytics/observations')
def observations(patient_id: UUID,metric_code: str|None=None,offset: int=Query(0,ge=0),limit: int=Query(100,ge=1,le=500),context=Depends(get_current_user)):
    c,u,p,_=patient_context(patient_id,context)
    q=c.table('healthsphere_medical_observations').select('*').eq('owner_id',u).eq('patient_id',p).neq('review_status','rejected')
    if metric_code: q=q.eq('metric_code',metric_code)
    rows=q.order('observation_date').order('id').range(offset,offset+limit-1).execute().data or []
    return {'observations':rows,'offset':offset,'limit':limit,'next_offset':offset+limit if len(rows)==limit else None,'notice':'Unverified extracted measurements; verify against original reports.'}


from datetime import date
from backend.services.patient_analytics_service import load_rows, summarize


def _analytics_result(patient_id, context, start_date, end_date, metric_code, category):
    c,u,p,_ = patient_context(patient_id, context)
    if start_date and end_date and start_date > end_date:
        raise HTTPException(422, 'Start date must not follow end date')
    try:
        return summarize(load_rows(c,u,p,start_date,end_date,metric_code,category))
    except OverflowError:
        raise HTTPException(422, 'Too many observations; narrow the date range') from None


@router.get('/analytics/summary')
def analytics_summary(patient_id: UUID, start_date: date|None=None, end_date: date|None=None, metric_code: str|None=Query(None,max_length=100), category: str|None=Query(None,max_length=100), context=Depends(get_current_user)):
    result = _analytics_result(patient_id,context,start_date,end_date,metric_code,category)
    for series in result['series']:
        series.pop('points')
    return result


@router.get('/analytics/trends')
def analytics_trends(patient_id: UUID, start_date: date|None=None, end_date: date|None=None, metric_code: str|None=Query(None,max_length=100), category: str|None=Query(None,max_length=100), context=Depends(get_current_user)):
    return _analytics_result(patient_id,context,start_date,end_date,metric_code,category)
