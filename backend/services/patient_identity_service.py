"""Conservative, rule-based identity gate for retrieved documents."""
import re
import unicodedata
from datetime import date
from collections import defaultdict


def normalize_name(value):
    value = unicodedata.normalize("NFKC", str(value or "")).casefold()
    return " ".join(re.findall(r"[^\W\d_]+", value, re.UNICODE))


def identity_status(text, patient):
    names = set()
    dates = set()
    invalid = False
    for line in text.splitlines():
        match = re.match(r"^\s*patient(?:\s+name)?\s*[:=]\s*(.*)$", line, re.I)
        if match:
            value = re.split(r"\s+(?:patient\s+id|date\s+of\s+birth|dob|age|sex|gender)\s*[:=]", match[1], maxsplit=1, flags=re.I)[0]
            name = normalize_name(value)
            if name:
                names.add(name)
        for match in re.finditer(r"\b(?:date\s+of\s+birth|dob)\s*[:=]\s*([^\s]+)", line, re.I):
            try:
                dates.add(date.fromisoformat(match[1]).isoformat())
            except ValueError:
                invalid = True
    expected = normalize_name(patient.get("full_name"))
    dob = str(patient.get("date_of_birth") or "")
    if len(names) > 1 or len(dates) > 1 or (names and expected and names != {expected}) or (dob and dates and dates != {dob}):
        return "conflict"
    if invalid or not expected or names != {expected}:
        return "unverified"
    return "matched" if dob and dates == {dob} else "partial"


def filter_patient_chunks(client, user_id, patient_id, candidates):
    if not candidates:
        return [], []
    patient = client.table("healthsphere_patients").select("full_name,date_of_birth").eq("id", patient_id).eq("owner_id", user_id).limit(1).execute().data
    if not patient:
        raise RuntimeError("Patient identity unavailable")
    from backend.services.document_readiness_service import list_document_readiness
    ready = {str(d["id"]): d for d in list_document_readiness(client=client, patient_id=patient_id) if d["ready_for_chat"] is True}
    ids = {str(c.get("document_id")) for c in candidates} & ready.keys()
    allowed = {}
    warnings = []
    for doc_id in sorted(ids):
        # Inspect every indexed chunk, not just the retrieved header.
        expected = int(ready[doc_id]["total_chunks"])
        rows = []
        for start in range(0, expected, 100):
            page = client.table("healthsphere_document_chunks").select("id,document_id,chunk_index,content").eq("owner_id", user_id).eq("patient_id", patient_id).eq("document_id", doc_id).order("chunk_index").range(start, min(start+99, expected-1)).execute().data or []
            rows.extend(page)
        status = "unverified"
        if [r["chunk_index"] for r in rows] == list(range(expected)) and expected > 0:
            status = identity_status("\n".join(r["content"] for r in rows), patient[0])
        if status in {"matched", "partial"}:
            allowed.update({str(r["id"]): (r, status) for r in rows})
        if status != "matched":
            warnings.append({"document_id": doc_id, "status": status, "excluded": status not in {"matched", "partial"}})
    results = []
    for c in candidates:
        entry = allowed.get(str(c.get("id")))
        if entry and str(entry[0]["document_id"]) == str(c.get("document_id")):
            results.append({**entry[0], "similarity": c.get("similarity"), "identity_status": entry[1]})
    return results, warnings
