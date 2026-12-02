"""Conservative first-pass extraction for explicitly labelled report rows."""
import re
from datetime import date
from backend.schemas.observation import Observation

METRICS = {
 'fasting plasma glucose': ('fasting_glucose','Fasting glucose','diabetes','mg/dL'),
 'fasting glucose': ('fasting_glucose','Fasting glucose','diabetes','mg/dL'),
 'random glucose': ('random_glucose','Random glucose','diabetes','mg/dL'),
 'hba1c': ('hba1c','HbA1c','diabetes','%'),
 'weight': ('body_weight','Weight','body','kg'),
 'heart rate': ('heart_rate','Heart rate','vitals','bpm'),
 'spo2': ('spo2','SpO2','vitals','%'),
 'alt': ('alt','ALT','liver','U/L'),
 'ast': ('ast','AST','liver','U/L'),
 'alp': ('alp','ALP','liver','U/L'),
 'creatinine': ('creatinine','Creatinine','kidney','mg/dL'),
 'hemoglobin': ('hemoglobin','Hemoglobin','cbc','g/dL'),
 'tsh': ('tsh','TSH','thyroid','mIU/L'),
}
NUM = r'\d+(?:\.\d+)?'

def extract_rows(pages):
    text = '\n'.join(p['text'] for p in pages)
    dates = set(re.findall(r'(?im)^\s*(?:visit date|report date|collection date)\s*:\s*(\d{4}-\d{2}-\d{2})\b',text))
    if len(dates) != 1:
        return []
    day = date.fromisoformat(dates.pop())
    result = {}
    for page in pages:
        for label, (code,name,category,unit) in METRICS.items():
            pattern = rf'(?im)^\s*{re.escape(label)}[ \t]*:?[ \t\n]+({NUM})[ \t\n]+{re.escape(unit)}(?=\s|$)'
            for m in re.finditer(pattern,page['text']):
                o = Observation(metric_code=code,metric_name=name,category=category,value=m[1],unit=unit,observation_date=day,source_page=page['page'],source_text=m[0].strip())
                result[(code,o.value,unit,day)] = o
        for m in re.finditer(rf'(?im)^\s*blood pressure[ \t]*:?[ \t\n]+({NUM})\s*/\s*({NUM})[ \t\n]+mmHg(?=\s|$)',page['text']):
            for code,name,val in [('systolic_bp','Systolic BP',m[1]),('diastolic_bp','Diastolic BP',m[2])]:
                o=Observation(metric_code=code,metric_name=name,category='vitals',value=val,unit='mmHg',observation_date=day,source_page=page['page'],source_text=m[0].strip())
                result[(code,o.value,o.unit,day)]=o
    return list(result.values())
