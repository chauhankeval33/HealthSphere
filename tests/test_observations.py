import unittest
from backend.services.observation_service import extract_rows
class TestObservations(unittest.TestCase):
    def test_report(self):
        rows=extract_rows([{'page':1,'text':'Visit date: 2026-11-15\nFasting plasma glucose\n114\nmg/dL\nHbA1c\nNot tested\n%\nBlood pressure\n128/80\nmmHg'}])
        self.assertEqual({r.metric_code:float(r.value) for r in rows},{'fasting_glucose':114,'systolic_bp':128,'diastolic_bp':80})
    def test_no_date(self):
        self.assertEqual(extract_rows([{'page':1,'text':'Weight 83 kg'}]),[])
    def test_wrong_unit(self):
        self.assertEqual(extract_rows([{'page':1,'text':'Visit date: 2026-11-15\nWeight 83 lb'}]),[])
