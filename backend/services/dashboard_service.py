from backend.schemas.dashboard import DashboardOverview


def get_dashboard_overview(client, months: int = 6):
    response = client.rpc(
        "get_healthsphere_dashboard",
        {"p_months": months},
    ).execute()

    result = DashboardOverview.model_validate(response.data)

    if result.months != months:
        raise ValueError("Unexpected dashboard month range")

    if len(result.monthly_activity) != months:
        raise ValueError("Invalid monthly activity length")

    if len(result.recent_activity) > 10:
        raise ValueError("Invalid recent activity length")

    for statuses in (
        result.extraction_statuses,
        result.indexing_statuses,
    ):
        if any(value < 0 for value in statuses.values()):
            raise ValueError("Invalid status count")

        if sum(statuses.values()) != result.kpis.total_documents:
            raise ValueError("Inconsistent document counts")

    if sum(
        item.total for item in result.measurement_types
    ) != result.kpis.total_observations:
        raise ValueError("Inconsistent observation counts")

    return result
