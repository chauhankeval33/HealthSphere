import unittest
from backend.services.patient_analytics_service import summarize


def row(i, value, day='2026-06-15', code='body_weight', unit='kg', status='ai_extracted'):
    return dict(id=str(i),value=value,observation_date=day,metric_code=code,metric_name=code,category='body',unit=unit,review_status=status,document_id='doc',source_page=1)


class TestPatientAnalytics(unittest.TestCase):
    def test_empty(self): self.assertEqual(summarize([])['total_observations'],0)
    def test_change(self):
        self.assertEqual(summarize([row(1,88),row(2,83,'2026-11-15')])['series'][0]['change'],-5)
    def test_units(self): self.assertEqual(len(summarize([row(1,88),row(2,180,unit='lb')])['series']),2)
    def test_rejected(self): self.assertEqual(summarize([row(1,88,status='rejected')])['total_observations'],0)
    def test_ambiguous(self):
        s=summarize([row(1,88),row(2,83)])['series'][0]
        self.assertIsNone(s['latest']); self.assertIsNone(s['change'])
    def test_single(self): self.assertIsNone(summarize([row(1,88)])['series'][0]['change'])
    def test_bp(self):
        s=row(1,128,code='systolic_bp',unit='mmHg'); d=row(2,80,code='diastolic_bp',unit='mmHg')
        self.assertEqual(len(summarize([s,d])['blood_pressure_pairs']),1)
        self.assertEqual(len(summarize([s,d,{**d,'id':'3'}])['blood_pressure_pairs']),0)
        self.assertEqual(len(summarize([s,{**d,'source_page':2}])['blood_pressure_pairs']),0)
