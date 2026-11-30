import argparse, json, csv, getpass, time, uuid, re
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from metrics import retrieval, mean, p95

BASE='http://127.0.0.1:8000'
ROOT=Path(__file__).parent

def request(path, body=None, token=None):
    headers={'Content-Type':'application/json'}
    if token: headers['Authorization']='Bearer '+token
    req=Request(BASE+path, data=None if body is None else json.dumps(body).encode(), headers=headers)
    with urlopen(req, timeout=180) as res: return json.load(res)

def token_from(obj):
    if isinstance(obj,dict):
        if isinstance(obj.get('access_token'),str): return obj['access_token']
        for v in obj.values():
            t=token_from(v)
            if t: return t
    return None

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--limit',type=int,default=3); args=parser.parse_args()
    if not 1<=args.limit<=30: parser.error('limit must be 1 to 30')
    request('/health')
    print('Use fictional patient data only. Chat calls save messages and consume Gemini usage.')
    token=token_from(request('/api/auth/login',{'email':input('Login email: '),'password':getpass.getpass('Password: ')}))
    if not token: raise SystemExit('Login response did not contain an access token.')
    patient=str(uuid.UUID(input('Fictional evaluation patient UUID: ').strip()))
    prefix='/api/patients/'+patient
    docs=request(prefix+'/documents',token=token)['documents']
    ready={str(d['id']):d['file_name'] for d in docs if d.get('ready_for_chat') is True}
    print('Ready documents:')
    for i,(id,name) in enumerate(ready.items(),1): print(i,name,id)
    ids=list(ready)
    mapping={}
    for month in ['June','July','August','September','October','November']:
        n=int(input(f'{month} original report number: '))
        if not 1<=n<=len(ids): raise SystemExit('Invalid report number')
        mapping[month]=ids[n-1]
    if len(set(mapping.values()))!=6: raise SystemExit('Select six distinct reports')
    if input('Confirmed original report values against dataset.json, and fictional data only? Type YES: ')!='YES': return
    cases=json.loads((ROOT/'dataset.json').read_text())[:args.limit]
    out=Path.home()/'Downloads'/('HealthSphere_Evaluation_'+time.strftime('%Y%m%d_%H%M%S')); out.mkdir()
    rows=[]
    for c in cases:
        row={**c,'status':'ok'}; start=time.perf_counter()
        try:
            payload={'question':c['question'],'match_count':5,'conversation_id':str(uuid.uuid4())}
            t=time.perf_counter(); search=request(prefix+'/documents/search',payload,token); row['search_seconds']=round(time.perf_counter()-t,3)
            retrieved=[str(r['document_id']) for r in search['results']]; row['retrieved_documents']=retrieved
            relevant={mapping[m] for m in c['months']}
            if relevant: row.update(retrieval(retrieved,relevant))
            row['retrieval_scope_ok']=all(x in ready for x in retrieved)
            t=time.perf_counter(); chat=request(prefix+'/chat',payload,token); row['chat_seconds']=round(time.perf_counter()-t,3)
            if chat['history_messages_used']!=0 or not chat['saved']: raise ValueError('Unexpected history or save status')
            row['answer']=chat['answer']; row['sources']=chat['sources']; row['review']='pending'
            if c.get('numbers'):
                found={float(x) for x in re.findall(r'(?<![\w.])\d+(?:\.\d+)?',chat['answer'])}
                row['numeric_presence_proxy']=all(any(abs(v-n)<=.05 for v in found) for n in c['numbers'])
        except HTTPError as e: row.update(status='error',error=f'HTTP {e.code}')
        except Exception as e: row.update(status='error',error=type(e).__name__)
        row['total_seconds']=round(time.perf_counter()-start,3); rows.append(row)
        (out/'results.json').write_text(json.dumps(rows,indent=2),encoding='utf-8')
        print(c['id'],row['status'],row['total_seconds'],'seconds',flush=True)
        if row['status']=='error': break
        time.sleep(2)
    ok=[r for r in rows if r['status']=='ok']; summary={'attempted':len(rows),'successful':len(ok),'errors':len(rows)-len(ok)}
    for key in ['hit_at_5','rr_at_5','recall_at_5','numeric_presence_proxy','retrieval_scope_ok','chat_seconds','search_seconds']:
        vals=[r[key] for r in ok if key in r]; summary[key+'_mean']=mean(vals); summary[key+'_n']=len(vals)
    summary['chat_p95_seconds']=p95([r['chat_seconds'] for r in ok]); summary['human_review']='pending'
    (out/'summary.json').write_text(json.dumps(summary,indent=2))
    fields=sorted(set().union(*(r.keys() for r in rows)))
    with (out/'results.csv').open('w',newline='',encoding='utf-8-sig') as f:
        w=csv.DictWriter(f,fieldnames=fields); w.writeheader(); w.writerows(rows)
    print(json.dumps(summary,indent=2)); print('Private results:',out)
if __name__=='__main__': main()
