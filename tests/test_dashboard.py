import unittest
from unittest.mock import Mock

from backend.services.dashboard_service import get_dashboard_overview


def sample_dashboard():
    return {
        "generated_at": "2026-12-02T10:00:00Z",
        "timezone": "UTC",
        "months": 1,
        "kpis": {
            "total_patients": 1,
            "total_documents": 2,
            "total_observations": 1,
            "total_visit_notes": 0,
            "unverified_observations": 1,
            "reports_requiring_review": 0,
            "completed_extractions": 1,
            "not_started_extractions": 1,
        },
        "monthly_activity": [
            {
                "month": "2026-12",
                "reports": 2,
                "patients": 1,
                "visits": 0,
            }
        ],
        "measurement_types": [
            {
                "metric_code": "body_weight",
                "metric_name": "Body weight",
                "total": 1,
            }
        ],
        "extraction_statuses": {
            "completed": 1,
            "not_started": 1,
        },
        "indexing_statuses": {
            "completed": 2,
        },
        "recent_activity": [],
    }


class TestDashboard(unittest.TestCase):

    def make_client(self, data):
        client = Mock()
        client.rpc.return_value.execute.return_value.data = data
        return client

    def test_valid_dashboard(self):
        client = self.make_client(sample_dashboard())
        result = get_dashboard_overview(client, 1)

        self.assertEqual(result.kpis.total_documents, 2)
        client.rpc.assert_called_once_with(
            "get_healthsphere_dashboard",
            {"p_months": 1},
        )

    def test_empty_dashboard(self):
        data = sample_dashboard()
        data["kpis"] = {
            key: 0 for key in data["kpis"]
        }
        data["monthly_activity"][0].update(
            reports=0, patients=0, visits=0
        )
        data["measurement_types"] = []
        data["extraction_statuses"] = {}
        data["indexing_statuses"] = {}

        result = get_dashboard_overview(
            self.make_client(data), 1
        )
        self.assertEqual(result.kpis.total_patients, 0)

    def test_inconsistent_extraction_counts(self):
        data = sample_dashboard()
        data["extraction_statuses"]["completed"] = 5

        with self.assertRaises(ValueError):
            get_dashboard_overview(
                self.make_client(data), 1
            )

    def test_inconsistent_observation_counts(self):
        data = sample_dashboard()
        data["measurement_types"][0]["total"] = 9

        with self.assertRaises(ValueError):
            get_dashboard_overview(
                self.make_client(data), 1
            )

    def test_invalid_month_range(self):
        with self.assertRaises(ValueError):
            get_dashboard_overview(
                self.make_client(sample_dashboard()), 6
            )

    def test_negative_status_count(self):
        data = sample_dashboard()
        data["extraction_statuses"] = {
            "completed": 3,
            "not_started": -1,
        }

        with self.assertRaises(ValueError):
            get_dashboard_overview(
                self.make_client(data), 1
            )

    def test_missing_response(self):
        with self.assertRaises(ValueError):
            get_dashboard_overview(
                self.make_client(None), 1
            )


if __name__ == "__main__":
    unittest.main()
