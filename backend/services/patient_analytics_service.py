"""Read-only, unit-separated patient analytics; no clinical interpretation."""
from collections import defaultdict
from decimal import Decimal

NOTICE = 'Unverified extracted measurements; verify against original reports.'
MAX_ROWS = 10000


def load_rows(client, owner, patient, start=None, end=None, metric=None, category=None):
    rows = []
    while True:
        q = (client.table('healthsphere_medical_observations')
             .select('id,metric_code,metric_name,category,value,unit,observation_date,document_id,source_page,review_status')
             .eq('owner_id', owner).eq('patient_id', patient).neq('review_status', 'rejected'))
        if start: q = q.gte('observation_date', str(start))
        if end: q = q.lte('observation_date', str(end))
        if metric: q = q.eq('metric_code', metric)
        if category: q = q.eq('category', category)
        batch = q.order('observation_date').order('id').range(len(rows), len(rows)+499).execute().data or []
        rows.extend(batch)
        if len(rows) > MAX_ROWS: raise OverflowError('Narrow the date range')
        if len(batch) < 500: return rows


def summarize(rows):
    groups = defaultdict(list)
    bp = defaultdict(lambda: defaultdict(list))
    for r in rows:
        if r['review_status'] == 'rejected': continue
        groups[(r['metric_code'], r['unit'])].append(r)
        if r['metric_code'] in ('systolic_bp','diastolic_bp') and r['unit'] == 'mmHg':
            bp[(r['observation_date'],r['document_id'],r['source_page'])][r['metric_code']].append(r)
    series = []
    for (code, unit), points in sorted(groups.items()):
        points.sort(key=lambda r:(r['observation_date'],r['id']))
        first,last = points[0],points[-1]
        # A date alone cannot establish order between multiple same-day readings.
        ambiguous = sum(r['observation_date']==first['observation_date'] for r in points)>1 or sum(r['observation_date']==last['observation_date'] for r in points)>1
        change = None if ambiguous or len(points)<2 else float(Decimal(str(last['value']))-Decimal(str(first['value'])))
        series.append(dict(metric_code=code,unit=unit,metric_name=last['metric_name'],category=last['category'],count=len(points),latest=None if sum(r['observation_date']==last['observation_date'] for r in points)>1 else last,change=change,points=points))
    pairs=[]
    for (day,doc,page), group in sorted(bp.items()):
        s,d=group['systolic_bp'],group['diastolic_bp']
        if len(s)==len(d)==1: pairs.append(dict(observation_date=day,document_id=doc,source_page=page,systolic=s[0],diastolic=d[0]))
    included=[r for g in series for r in g['points']]
    return dict(total_observations=len(included),total_source_reports=len({r['document_id'] for r in included}),series=series,blood_pressure_pairs=pairs,notice=NOTICE)
