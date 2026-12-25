let editingNoteId = null;

/* Patient Workspace — HealthSphere frontend. */

const $ = (s, r = document) => r.querySelector(s);

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
}[c]));



const age = d => {
  if (!d) return '—';
  const NOW = new Date();
  const b = new Date(d);
  if (!Number.isFinite(b.getTime()) || b > NOW) return '—';
  let a = NOW.getUTCFullYear() - b.getUTCFullYear();
  if (NOW < Date.UTC(NOW.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate())) a--;
  return a;
};

const fd = d => {
  if (!d || d === 'Not available') return 'Not available';
  return new Date(d).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  });
};

const ini = n => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();

const sv = (d, w = 20, h = 20) =>
  `<svg width="${w}" height="${h}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

const ic = {
  search: sv('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  up: sv('<path d="M12 16V4M6 10l6-6 6 6M5 20h14"/>'),
  back: sv('<path d="m15 6-6 6 6 6"/>'),
  arrow: sv('<path d="M5 12h14M13 6l6 6-6 6"/>', 24, 24)
};

/* ---------- Patient API Integration ---------- */

function formatPatientDate(value) {
  if (!value) return 'Not available';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}

function getRelativeDate(value) {
  if (!value) return 'Not available';
  const date = new Date(value);
  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} mo ago`;
  return `${Math.floor(months / 12)} yr ago`;
}

function chatStorageKey(patientId) {
  return `hs_chat_${patientId}`;
}

async function fetchPatients() {
  const result = await apiRequest('/api/patients/');
  return (result.patients || []).map(patient => ({
    id: String(patient.id),
    name: patient.full_name || '',
    dob: patient.date_of_birth || '',
    sex: patient.gender || 'Not specified',
    bg: patient.blood_group || 'Not specified',
    since: formatPatientDate(patient.created_at),
    upd: getRelativeDate(patient.updated_at || patient.created_at),
    phone: patient.phone || '',
    email: patient.email || '',
    doc: 'Not specified',
    emerg: 'Not provided',
    allergies: Array.isArray(patient.allergies) ? patient.allergies : [],
    cond: Array.isArray(patient.medical_conditions) ? patient.medical_conditions : [],
    meds: [], notes: [], files: [], chat: [],
    conversationId: null,
    chatHistoryLoaded: false,
    tab: 'ask'
  }));
}

async function loadPatients() {
  const token = authToken;
  const patients = await fetchPatients();
  if (token === authToken) P.splice(0, P.length, ...patients);
}

function mapBackendDocument(doc) {
  const fileName = doc.file_name || 'Untitled document';
  const extension = fileName.includes('.')
    ? fileName.split('.').pop().toUpperCase().slice(0, 4) : 'FILE';
  const mimeType = doc.mime_type || '';
  const sizeBytes = Number(doc.file_size || 0);
  let documentType = 'Document';
  if (mimeType === 'application/pdf') documentType = 'PDF document';
  else if (mimeType.startsWith('image/')) documentType = 'Image';
  let fileSize = '—';
  if (sizeBytes > 0) {
    fileSize = sizeBytes >= 1048576
      ? (sizeBytes / 1048576).toFixed(1) + ' MB'
      : Math.max(1, Math.round(sizeBytes / 1024)) + ' KB';
  }
  return {
    id: String(doc.id), name: fileName, type: documentType,
    ext: extension, date: doc.created_at ? doc.created_at.slice(0, 10) : '',
    size: fileSize, mime_type: mimeType, file_size: sizeBytes,
    indexing_status: doc.indexing_status || "unknown",
    ready_for_chat: doc.ready_for_chat === true, can_retry: doc.can_retry === true,
    extraction_status: doc.extraction_status || "unknown", extraction_scheduled: doc.extraction_scheduled === true
  };
}

async function loadPatientDetails(patientId) {
  const token = authToken;
  const path = `/api/patients/${encodeURIComponent(patientId)}`;
  const [result, notesResult, documentsResult] = await Promise.all([
    apiRequest(path), apiRequest(path + '/notes/'), apiRequest(path + '/documents')
  ]);
  const patient = result.patient || result;
  const backendDocuments = documentsResult.documents || documentsResult.data || [];
  const patientFiles = backendDocuments.map(mapBackendDocument);
  const visitNotes = (notesResult.notes || []).map(note => ({
    id: String(note.id), title: note.title || '',
    date: note.visit_date || '', doctor: note.doctor || '', body: note.body || ''
  }));

  const patientRecord = {
    id: String(patient.id), name: patient.full_name || '',
    dob: patient.date_of_birth || '', sex: patient.gender || 'Not specified',
    bg: patient.blood_group || 'Not specified',
    since: formatPatientDate(patient.created_at),
    upd: getRelativeDate(patient.updated_at || patient.created_at),
    phone: patient.phone || '', email: patient.email || '',
    doc: patient.primary_physician || 'Not specified',
    emerg: patient.emergency_contact_name || 'Not provided',
    ephone: patient.emergency_contact_phone || '',
    address: patient.address || '',
    allergies: Array.isArray(patient.allergies) ? patient.allergies : [],
    cond: Array.isArray(patient.medical_conditions) ? patient.medical_conditions : [],
    meds: Array.isArray(patient.medications) ? patient.medications : [],
    notes: visitNotes, files: patientFiles, chat: [],
    conversationId: sessionStorage.getItem(chatStorageKey(String(patient.id))) || null,
    chatHistoryLoaded: false, tab: 'ask'
  };

  if (token !== authToken) return;
  const existingIndex = P.findIndex(p => p.id === patientRecord.id);
  if (existingIndex !== -1) P[existingIndex] = patientRecord;
  else P.push(patientRecord);

  console.log('Visit notes loaded:', visitNotes.length);
  console.log('Documents loaded:', patientFiles.length);
  return patientRecord;
}

const P = [];

const src = p => [
  ...p.notes.map(n => ({ ...n, kind: 'NOTE', sub: 'Visit note', name: n.title })),
  ...p.files.map(f => ({ ...f, kind: f.ext, sub: f.type }))
].sort((a, b) => b.date.localeCompare(a.date));

/* ---------- Home ---------- */

function patientMeta(p) {
  const years = age(p.dob);
  return [
    Number.isFinite(years) ? `${years} yrs` : '',
    p.sex !== 'Not specified' ? p.sex : '',
    p.bg !== 'Not specified' ? `Blood ${p.bg}` : ''
  ].filter(Boolean);
}

function actionMenu(label, actions) {
  return `<details class="hs-patient-menu">
    <summary aria-label="${esc(label)}" title="${esc(label)}">${sv('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>')}</summary>
    <div class="hs-menu-actions">${actions}</div>
  </details>`;
}

function patientRow(p) {
  const record = `Record ${p.id.slice(0, 8)}`;
  return `<article class="hs-directory-row">
    <a class="hs-patient-row" href="#/patient/${encodeURIComponent(p.id)}">
      <span class="hs-initials" aria-hidden="true">${esc(ini(p.name))}</span>
      <span class="hs-row-name"><b>${esc(p.name)}</b>
        <small title="${esc(p.id)}">${esc([record, ...patientMeta(p)].join(' · '))}</small>
      </span>
      <span class="hs-conditions">${esc(p.cond.join(', ') || 'No conditions recorded')}</span>
      <span class="hs-updated">Updated ${esc(p.upd)}</span>
      ${ic.arrow}
    </a>
    ${actionMenu('Actions for ' + p.name, `<button class="btn danger" data-act="deletepatient" data-id="${esc(p.id)}">Delete patient</button>`)}
  </article>`;
}

function showDeletePatientConfirmation(patientId) {
  const patient = P.find(item => item.id === patientId);

  if (!patient) {
    toast('Patient not found');
    return;
  }

  open(`
    <header>
      <h2>Delete patient?</h2>
    </header>
    <div class="body">
      <p>You are about to permanently delete:</p>
      <p><strong>${esc(patient.name)}</strong><br>Record ${esc(patient.id)}</p>
      <p>This will also delete their uploaded document records, visit notes,
      AI analyses, chat history and associated database data.</p>
      <p><strong>This action cannot be undone.</strong></p>
    </div>
    <footer>
      <button class="btn" data-act="close">Cancel</button>
      <button class="btn danger" data-act="confirmdeletepatient"
        data-id="${esc(patient.id)}">Delete permanently</button>
    </footer>
  `);
}

async function deletePatient(patientId, button) {
  const patient = P.find(item => item.id === patientId);

  if (!patient) {
    toast('Patient not found');
    return;
  }

  if (button) {
    button.disabled = true;
    button.textContent = 'Deleting...';
  }

  try {
    const result = await apiRequest(
      `/api/patients/${encodeURIComponent(patientId)}`,
      { method: 'DELETE' }
    );

    const index = P.findIndex(item => item.id === patientId);
    if (index !== -1) P.splice(index, 1);

    close();
    drawList();

    if (result.storage_cleanup_warning) {
      toast('Patient deleted, but some stored files need cleanup');
    } else {
      toast('Patient deleted successfully');
    }
  } catch (error) {
    if (button) {
      button.disabled = false;
      button.textContent = 'Delete permanently';
    }

    toast(error.message || 'Unable to delete patient');
  }
}

function filterPatients(patients, query) {
  const q = query.trim().toLowerCase();
  return patients.filter(p => [p.name, p.phone, p.id, ...p.cond].join(' ').toLowerCase().includes(q));
}

function drawList() {
  const target = $('#list');
  if (!target) return;
  const r = filterPatients(P, $('#q')?.value || '');
  target.innerHTML = r.map(patientRow).join('') || `<p class="hs-empty">${P.length ? 'No matching patients. Try a different search.' : 'Add your first patient to start a record.'}</p>`;
  const count = $('#hs-patient-count');
  if (count) count.textContent = `${r.length} of ${P.length} patients`;
}

function home() {
  $('#app').innerHTML = `<section class="wrap hs-patients">
    <div class="hs-dash-head">
      <h1>Patients</h1>
      <label class="search">${ic.search}<input id="q" type="search" placeholder="Search name, condition, phone or ID" aria-label="Search patients"></label>
      <button class="btn pri" data-act="new">${ic.plus} New patient</button>
    </div>
    <div id="hs-patient-count" role="status"></div>
    <div id="list"></div>
  </section>`;
  drawList();
}

document.addEventListener('click', e => {
  document.querySelectorAll('.hs-patient-menu[open]').forEach(menu => {
    if (!menu.contains(e.target) || e.target.closest('button')) {
      if (menu.contains(e.target)) menu.querySelector('summary').focus();
      menu.open = false;
    }
  });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.querySelectorAll('.hs-patient-menu[open]').forEach(menu => {
    menu.open = false; menu.querySelector('summary')?.focus();
  });
});

/* ---------- Detail ---------- */

let readinessTimer = null;
let readinessGeneration = 0;
const retrying = new Set();
const statusLabels = {indexed:'Ready for chat', pending:'Waiting to process', indexing:'Processing document…', failed:'Processing failed', recovery_required:'Interrupted — retry available', not_indexed:'Not indexed', unknown:'Status unavailable'};
function statusMarkup(f) {
  const state = f.ready_for_chat ? 'indexed' : (f.indexing_status === 'indexed' ? 'unknown' : f.indexing_status);
  return `<span class="hs-status hs-${esc(state)}">${esc(statusLabels[state] || statusLabels.unknown)}</span>`;
}
const extracting = new Set();
const extractionLabels = {unknown:'Analytics status unavailable',pending:'Not extracted',queued:'Waiting for extraction…',processing:'Extracting measurements…',completed:'Analytics ready',failed:'Extraction failed',recovery_required:'Extraction interrupted',identity_conflict:'Patient identity conflict',review_required:'Review required'};
function extractionMarkup(f) {
  const state = extracting.has(f.id) ? 'processing' : f.extraction_status;
  const cls = ({completed:'indexed',processing:'indexing',queued:'pending',failed:'failed',recovery_required:'recovery_required',identity_conflict:'failed',review_required:'recovery_required'})[state] || 'unknown';
  const retry = ['pending','failed','recovery_required'].includes(state);
  return `<span class="hs-status hs-${cls}">${esc(extractionLabels[state] || extractionLabels.unknown)}</span>${retry ? `<button class="btn" data-act="extractobservations" data-id="${esc(f.id)}">${state==='pending'?'Extract measurements':'Retry extraction'}</button>` : ''}`;
}
async function retryExtraction(p,id) {
  const f=p.files.find(x=>x.id===id), token=authToken;
  if (!f || extracting.has(id) || !['pending','failed','recovery_required'].includes(f.extraction_status)) return;
  extracting.add(id); refreshFileUI(p); startReadinessPolling(p);
  try {
    const result=await apiRequest(`/api/patients/${encodeURIComponent(p.id)}/documents/${encodeURIComponent(id)}/extract-observations`,{method:'POST'});
    if(curr()===p && token===authToken) toast(extractionLabels[result.status] || 'Extraction status updated');
  } catch(error) { if(curr()===p && token===authToken) toast(error.message); }
  finally { extracting.delete(id); if(curr()===p && token===authToken) startReadinessPolling(p); }
}
function stopReadinessPolling() {
  clearTimeout(readinessTimer);
  readinessGeneration++;
}
function refreshFileUI(p) {
  if (curr() !== p || !authToken) return;
  const fileCount = $('#t-files .cnt');
  if (fileCount) fileCount.textContent = p.files.length;
  if (p.tab === 'files' && $('#pane') && !$('.hs-patient-menu[open]')) {
    const focused = document.activeElement;
    const action = focused.dataset.act;
    const id = focused.dataset.id;
    $('#pane').innerHTML = pane(p, src(p));
    if (action && id && !focused.isConnected) {
      const button = [...$('#pane').querySelectorAll('button')].find(b => b.dataset.act === action && b.dataset.id === id);
      button?.focus({preventScroll:true});
    }
  }
  if (p.tab === 'ask' && $('.klist')) {
    const sources = src(p);
    $('.side .lbl small').textContent = `${sources.length} items`;
    $('.klist').innerHTML = sources.map(row).join('') || '<p class="mut">No files or notes yet.</p>';
  }
}
function startReadinessPolling(p) {
  stopReadinessPolling();
  const generation = readinessGeneration, token = authToken;
  const deadline = Date.now() + 15 * 60 * 1000;
  const active = () => generation === readinessGeneration && token === authToken && curr() === p;
  const tick = async () => {
    if (!active()) return;
    try {
      const result = await apiRequest(`/api/patients/${encodeURIComponent(p.id)}/documents`, {signal: AbortSignal.timeout(20000)});
      if (!active()) return;
      const old = new Map(p.files.map(f=>[f.id,f]));
      p.files = (result.documents || []).map(mapBackendDocument).map(f=>{
        const previous=old.get(f.id);
        if(f.extraction_status==='pending' && previous?.extraction_scheduled && Date.now()<deadline) { f.extraction_status='queued'; f.extraction_scheduled=true; }
        return f;
      });
      const changed=p.files.some(f=>f.extraction_status==='completed' && old.get(f.id)?.extraction_status!=='completed');
      refreshFileUI(p);
      if(changed && p.tab==='analytics') loadAnalytics(p);
    } catch (error) { if (!active()) return; }
    if (active() && Date.now() < deadline && p.files.some(f => ['pending','indexing'].includes(f.indexing_status) || ['queued','processing','unknown'].includes(f.extraction_status) || retrying.has(f.id) || extracting.has(f.id))) readinessTimer = setTimeout(tick, 3000);
  };
  readinessTimer = setTimeout(tick, 0);
}
async function retryIndexing(p, id) {
  if (retrying.has(id) || !p.files.find(f => f.id === id && f.can_retry)) return;
  const token = authToken;
  retrying.add(id); refreshFileUI(p); startReadinessPolling(p);
  try {
    await apiRequest(`/api/patients/${encodeURIComponent(p.id)}/documents/${encodeURIComponent(id)}/index`, {method:'POST'});
    if (curr() === p && token === authToken) toast('Indexing completed');
  } catch (error) { if (curr() === p && token === authToken) toast(error.message); }
  finally {
    retrying.delete(id);
    if (curr() === p && token === authToken) {
      try { const r = await apiRequest(`/api/patients/${encodeURIComponent(p.id)}/documents`); if (curr() === p && token === authToken) p.files = (r.documents || []).map(mapBackendDocument); } catch (_) {}
      if (curr() === p && token === authToken) { refreshFileUI(p); startReadinessPolling(p); }
    }
  }
}

const deletingDocuments = new Set();

async function deleteDocument(patient, documentId) {
  if (!patient || !authToken) return;

  const file = patient.files.find(f => f.id === documentId);

  if (!file || deletingDocuments.has(documentId)) return;

  if (['pending', 'indexing'].includes(file.indexing_status) ||
      retrying.has(documentId) || extracting.has(documentId) || ['queued','processing'].includes(file.extraction_status)) {
    toast('Wait until document processing finishes');
    return;
  }

  const confirmed = window.confirm(
    'Permanently delete this document?\\n\\n' +
    file.name +
    '\\n\\nPreviously saved chat answers may still contain information from this document.' +
    '\\n\\nThis action cannot be undone.'
  );

  if (!confirmed) return;

  const token = authToken;
  deletingDocuments.add(documentId);
  stopReadinessPolling();

  try {
    await apiRequest(
      `/api/patients/${encodeURIComponent(patient.id)}/documents/${encodeURIComponent(documentId)}`,
      { method: 'DELETE' }
    );

    if (token !== authToken || curr() !== patient) return;

    patient.files = patient.files.filter(f => f.id !== documentId);

    detail(patient);
    toast('Document deleted successfully');

  } catch (error) {
    if (token === authToken && curr() === patient) {
      toast(error.message || 'Unable to delete document');
    }
  } finally {
    deletingDocuments.delete(documentId);

    if (token === authToken && curr() === patient) {
      startReadinessPolling(patient);
    }
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-act="deletedocument"]');

  if (!button || button.disabled) return;

  event.preventDefault();
  event.stopImmediatePropagation();

  const patient = curr();
  if (!patient) return;

  const menu = button.closest('details');
  if (menu) {
    menu.open = false;
    $('summary', menu).focus();
  }
  button.disabled = true;

  deleteDocument(patient, button.dataset.id).finally(() => {
    if (button.isConnected) button.disabled = false;
  });
}, true);

function detail(p) {
  const tabs = [
    ['ask', 'Ask AI'], ['files', 'Reports', p.files.length],
    ['visits', 'Visit notes', p.notes.length], ['analytics', 'Analytics'], ['profile', 'Profile']
  ];

  $('#app').innerHTML = `<section class="wrap hs-patient-workspace">
    <a class="back" href="#/patients">${ic.back} All patients</a>
    <div class="phead">
      <span class="hs-initials" aria-hidden="true">${esc(ini(p.name))}</span>
      <div class="pinfo">
        <h1 class="nm">${esc(p.name)}</h1>
        <p class="hs-patient-meta">${[...patientMeta(p), `Record ${p.id.slice(0, 8)}`, `Patient since ${p.since}`].map(item => `<span>${esc(item)}</span>`).join('')}</p>
      </div>
      <div class="acts">
        <button class="btn" data-act="upload">${ic.up} Upload files</button>
        <button class="btn pri" data-act="addnote">${ic.plus} Add visit note</button>
      </div>
    </div>
    <div class="tabs" role="tablist" aria-label="Patient record">
      ${tabs.map(t => `<button class="tab" role="tab" aria-controls="pane" id="t-${t[0]}" aria-selected="${p.tab === t[0]}" tabindex="${p.tab === t[0] ? 0 : -1}" data-act="tab" data-v="${t[0]}">${t[1]}${t[2] !== undefined ? `<span class="cnt">${t[2]}</span>` : ''}</button>`).join('')}
      <span class="hs-tab-line" aria-hidden="true"></span>
    </div>
    <div id="pane" role="tabpanel" tabindex="0"></div>
  </section>`;

  const tabsElement = $('.tabs');
  const observer = new ResizeObserver(() => {
    if (!tabsElement.isConnected) return observer.disconnect();
    positionTabLine(tabsElement);
  });
  tabsElement.querySelectorAll('.tab').forEach(tab => observer.observe(tab));
  showPatientTab(p);
  startReadinessPolling(p);
}

function positionTabLine(tabs) {
  const active = $('[aria-selected=true]', tabs);
  const line = $('.hs-tab-line', tabs);
  line.style.transform = `translateX(${active.offsetLeft}px) scaleX(${active.offsetWidth})`;
}

function showPatientTab(p) {
  const tabs = $('.tabs');
  for (const button of tabs.querySelectorAll('.tab')) {
    const selected = button.dataset.v === p.tab;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  const active = $('#t-' + p.tab);
  const panel = $('#pane');
  panel.setAttribute('aria-labelledby', active.id);
  panel.innerHTML = pane(p, src(p));
  positionTabLine(tabs);
  active.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  if (p.tab === 'ask') {
    drawChat(p);
    restoreChatHistory(p);
  }
  if (p.tab === 'analytics') loadAnalytics(p);
}

const row = s => `<button class="src" data-act="src" data-id="${esc(s.id)}" data-k="${esc(s.kind)}">
  <span class="bdg">${esc(s.kind)}</span>
  <span class="sbody"><b title="${esc(s.name)}">${esc(s.name)}</b><span>${esc(s.sub)} · ${fd(s.date)}</span>${s.kind !== "NOTE" ? statusMarkup(s) : ""}</span>
</button>`;

function pane(p, S) {
  if (p.tab === 'analytics') return '<div id="analyticsPane" class="box" aria-live="polite">Loading health analytics…</div>';
if (p.tab === 'ask') {
  return `<div class="ask">
    <div class="chat">
      <div class="msgs" id="msgs" aria-live="polite"></div>
      <div class="inp">
        <div class="row">
          <textarea id="ta" rows="1" placeholder="e.g. How has HbA1c changed since the last three visits?" aria-label="Ask a question about this patient"></textarea>
          <button class="send" data-act="send" aria-label="Send question">${ic.arrow}</button>
        </div>
        <p class="fine">Check answers against the original records before making clinical decisions.</p>
      </div>
    </div>

    <aside class="side">
      <div class="box" style="margin:0">
        <h3 class="lbl">Sources <small>${S.length} items</small></h3>
        <div class="klist">${S.map(row).join('') || '<p class="mut">No files or notes yet. Add a visit note or upload a report to get started.</p>'}</div>
        <div class="pair">
          <button class="btn" data-act="upload">Upload files</button>
          <button class="btn" data-act="addnote">Add note</button>
        </div>
      </div>
    </aside>
  </div>`;
}


  if (p.tab === 'visits') {
    return `<div class="tl">${p.notes.map(n => `<details>
      <summary>${esc(n.title)}<small>${fd(n.date)}${n.doctor ? ' · ' + esc(n.doctor) : ''}</small></summary>
      <p>${esc(n.body)}</p>
      <div class="pair" style="margin:12px 0">
        <button class="btn" data-act="editnote" data-id="${esc(n.id)}">Edit</button>
        <button class="btn" data-act="deletenote" data-id="${esc(n.id)}">Delete</button>
      </div>
    </details>`).join('') || '<p class="mut">No visit notes yet.</p>'}</div>`;
  }

  if (p.tab === 'files') {
    return `<div class="hs-reports">
      ${p.files.map(f => `<div class="frow">
        <span class="bdg">${esc(f.ext)}</span>
        <div class="hs-file-info"><b>${esc(f.name)}</b><div class="meta">${esc(f.type)} · Uploaded ${fd(f.date)} · ${esc(f.size)}</div></div><div class="hs-file-states">${statusMarkup(f)}${extractionMarkup(f)}</div><div class="hs-file-actions">
        ${f.can_retry || retrying.has(f.id) ? `<button class="btn" data-act="retryindex" data-id="${esc(f.id)}" ${retrying.has(f.id) ? "disabled" : ""}>${retrying.has(f.id) ? "Retrying…" : "Retry indexing"}</button>` : ""}
        <button class="btn pri" data-act="src" data-id="${esc(f.id)}" data-k="${esc(f.ext)}">Preview</button>
        <button class="btn" data-act="analyze" data-id="${esc(f.id)}">Analyze</button>
        ${actionMenu('Actions for ' + f.name, `<button class="btn" data-act="history" data-id="${esc(f.id)}">Analysis history</button>
        <button class="btn hs-delete-file"
          data-act="deletedocument"
          data-id="${esc(f.id)}"
          ${['pending', 'indexing'].includes(f.indexing_status) || retrying.has(f.id) || extracting.has(f.id) || ['queued','processing'].includes(f.extraction_status) ? 'disabled' : ''}>
          Delete
        </button>`)}
        </div>
      </div>`).join('') || '<p class="hs-empty">No reports yet. Upload a PDF or image to start.</p>'}
    </div>`;
  }

  const kv = o => `<dl class="kv">${o.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v || '\u2014')}</dd>`).join('')}</dl>`;
  return `<div class="hs-profile-head">
    <button class="btn pri" data-act="editpatient">Edit patient</button>
  </div>
  <div class="pg">
    <div class="box"><h3 class="lbl">Identity</h3>${kv([['Name', p.name], ['Born', fd(p.dob)], ['Sex', p.sex], ['Blood group', p.bg]])}</div>
    <div class="box"><h3 class="lbl">Contact</h3>${kv([['Phone', p.phone], ['Email', p.email], ['Address', p.address]])}</div>
    <div class="box"><h3 class="lbl">Emergency contact</h3>${kv([['Name', p.emerg], ['Phone', p.ephone]])}</div>
    <div class="box"><h3 class="lbl">Medical baseline</h3>${kv([['Allergies', p.allergies.join(', ')], ['Conditions', p.cond.join(', ')], ['Medications', p.meds.join('; ')]])}</div>
    <div class="box"><h3 class="lbl">Primary physician</h3>${kv([['Doctor', p.doc]])}</div>
  </div>`;
}

/* ---------- RAG Chatbot and citations ---------- */

const CHIPS = [
  'Summarise this patient’s history',
  'What medications are they on?',
  'Any known allergies?',
  'What happened at the last visit?',
  'Show the latest lab results',
  'How has blood pressure changed?'
];

/*
 * Normalize the complete citation structure returned by the backend.
 * Keep document and chunk metadata so citations survive chat restoration.
 */

function normalizeChatSources(sources) {
  if (!Array.isArray(sources)) return [];

  const normalized = sources.map((source, index) => ({
    source_index: Number(source.source_index || index + 1),
    document_id: String(source.document_id || source.id || ''),
    file_name: source.file_name || source.name || 'Source document',
    similarity: source.similarity ?? null,
    chunks: Array.isArray(source.chunks)
      ? source.chunks.map(chunk => ({
          chunk_id: String(chunk.chunk_id || ''),
          chunk_index: Number(chunk.chunk_index ?? 0),
          similarity: chunk.similarity ?? null,
          matched_content: String(chunk.matched_content || '')
        }))
      : []
  }));

  const unique = new Map();
  normalized.forEach(source => {
    const key = source.document_id || `${source.source_index}-${source.file_name}`;
    if (!unique.has(key)) unique.set(key, source);
  });

  return [...unique.values()];
}

/* Find a source by its source number and chunk number. */

function findCitationSource(sources, sourceIndex, chunkIndex) {
  const source = (sources || []).find(
    item => Number(item.source_index) === Number(sourceIndex)
  );

  if (!source) return null;

  const chunk = (source.chunks || []).find(
    item => Number(item.chunk_index) === Number(chunkIndex)
  );

  if (!chunk) return null;

  return { source, chunk };
}

/*
 * Convert only recognized citation markers into buttons.
 * All other answer text is HTML-escaped before it is displayed.
 */


/* Render Markdown safely and convert recognized citations into inline buttons. */

function renderChatAnswer(answer, sources) {
  const text = String(answer || "");
  const citationPattern = /\[(?:Source\s+\d+\s*,\s*chunk\s+\d+\s*)(?:;\s*Source\s+\d+\s*,\s*chunk\s+\d+\s*)*\]/gi;
  const citations = [];

  // Replace citations temporarily so Markdown cannot interpret them as links.
  const markdown = text.replace(citationPattern, original => {
    const seen = new Set();
    return [...original.matchAll(/Source\s+(\d+)\s*,\s*chunk\s+(\d+)/gi)].map(([, source, chunk]) => {
    const key = `${Number(source)}:${Number(chunk)}`;
    if (seen.has(key)) return '';
    seen.add(key);
    const sourceIndex = Number(source);
    const chunkIndex = Number(chunk);
    const found = findCitationSource(sources, sourceIndex, chunkIndex);
    const token = `HEALTHSPHERECITATIONTOKEN${citations.length}END`;

    citations.push({
      token,
      sourceIndex,
      chunkIndex,
      available: Boolean(found)
    });

    return token;
    }).filter(Boolean).join(" ");
  });

  let html;

  if (window.marked && window.DOMPurify) {
    html = window.marked.parse(markdown, {
      gfm: true,
      breaks: false
    });

    // Never insert unsanitized model-generated HTML.
    html = window.DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true }
    });
  } else {
    html = `<p>${esc(markdown)}</p>`;
  }

  // Restore citations as small, clickable references.
  citations.forEach(citation => {
    const button = citation.available
      ? `<button type="button" class="inline-citation"
          data-act="chunkcite"
          data-source="${citation.sourceIndex}"
          data-chunk="${citation.chunkIndex}"
          title="View cited source">
          [${citation.sourceIndex}]
        </button>`
      : `<span class="citation-unavailable">[${citation.sourceIndex}]</span>`;

    html = html.replace(citation.token, button);
  });

  return `<div class="answer-text">${html}</div>`;
}


/* Render a clean source list below the assistant answer. */

function renderChatSources(sources) {
  const uniqueSources = normalizeChatSources(sources);
  if (!uniqueSources.length) return "";

  return `
    <section class="cites" aria-label="Answer sources">
      <div class="citation-heading">Sources</div>
      <div class="cite-list">
        ${uniqueSources.map(source => `
          <article class="cite-card">
            <div class="cite-card-main">
              <span class="cite-number">${source.source_index}</span>
              <span class="cite-filename">${esc(source.file_name)}</span>
            </div>
            ${source.document_id ? `
              <button type="button" class="cite-open"
                data-act="cite"
                data-id="${esc(source.document_id)}"
                data-name="${esc(source.file_name)}">
                View source
              </button>
            ` : ""}
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

/* Show the exact retrieved chunk in a citation detail modal. */

function showChunkCitation(p, sources, sourceIndex, chunkIndex) {
  const found = findCitationSource(sources, sourceIndex, chunkIndex);

  if (!found) {
    toast('Citation details are unavailable');
    return;
  }

  const { source, chunk } = found;
  const content = chunk.matched_content || 'Matched text was not returned by the API.';

  open(`<header>
      <h2>Source ${source.source_index}, chunk ${chunk.chunk_index}</h2>
      <p class="mut">${esc(source.file_name)}</p>
    </header>
    <div class="body">
      <div class="box" style="margin:0 0 16px">
        <h3 class="lbl">Retrieved source text</h3>
        <div style="white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.7">${esc(content)}</div>
      </div>
      <p class="note">This is the text retrieved from the indexed document for this answer. Verify clinical details against the original document.</p>
    </div>
    <footer>
      <button class="btn" data-act="close">Close</button>
      ${source.document_id ? `<button class="btn pri" data-act="cite" data-id="${esc(source.document_id)}" data-name="${esc(source.file_name)}">Open original document</button>` : ''}
    </footer>`);
}

function drawChat(p, focusLatest = false) {
  const m = $('#msgs');
  if (!m) return;

  const previousScroll = m.scrollTop;
  const hadMessages = !!m.querySelector('.bub');
  const shouldFocus = focusLatest || !hadMessages;

  if (!p.chat.length) {
    m.innerHTML = `<div class="hero">
      <h2>Ask about ${esc(p.name.split(' ')[0])}&rsquo;s health</h2>
      <p>Ask about reports and visit notes. Open a source to check the answer.</p>
      <div class="chips">
        ${CHIPS.map(c => `<button class="chip" data-act="chip" data-q="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>
    </div>`;
    return;
  }

  m.innerHTML = p.chat.map((message, messageIndex) => {
    if (message.typing) {
      return '<div class="bub a dots"><span></span><span></span><span></span></div>';
    }

    if (message.r === 'u') {
      return `<div class="bub u">${esc(message.t)}</div>`;
    }

    return `<div class="bub a" data-message-index="${messageIndex}">
      ${renderChatAnswer(message.t, message.sources)}
      ${renderChatSources(message.sources)}
    </div>`;
  }).join('') +
    '<div class="chat-scroll-spacer" aria-hidden="true"></div>';

  const questions = m.querySelectorAll('.bub.u');
  const latestQuestion = questions[questions.length - 1];
  const spacer = m.querySelector('.chat-scroll-spacer');

  function latestQuestionTop() {
    if (!latestQuestion) return 0;

    const paddingTop =
      parseFloat(getComputedStyle(m).paddingTop) || 0;

    return Math.max(
      0,
      m.scrollTop +
      latestQuestion.getBoundingClientRect().top -
      m.getBoundingClientRect().top -
      m.clientTop -
      paddingTop
    );
  }

  function updateScrollSpace() {
    if (!m.isConnected || !spacer.isConnected) return;

    spacer.style.height = '0px';

    const target = latestQuestionTop();
    const maximumScroll = m.scrollHeight - m.clientHeight;

    spacer.style.height =
      Math.ceil(Math.max(0, target - maximumScroll)) + 'px';
  }

  updateScrollSpace();

  m.scrollTop = shouldFocus
    ? latestQuestionTop()
    : previousScroll;

  // Keep the latest question below the sticky workspace header.
  if (focusLatest && latestQuestion) {
    requestAnimationFrame(() => {
      if (!m.isConnected || !latestQuestion.isConnected) return;

      const header = document.querySelector('.top');
      const tabs = document.querySelector('.tabs');

      let visibleTop = header
        ? Math.max(0, header.getBoundingClientRect().bottom)
        : 0;

      if (tabs && getComputedStyle(tabs).position === 'sticky') {
        const tabsRect = tabs.getBoundingClientRect();

        if (tabsRect.top <= visibleTop + 2) {
          visibleTop = Math.max(visibleTop, tabsRect.bottom);
        }
      }

      visibleTop += 12;

      const questionRect = latestQuestion.getBoundingClientRect();

      if (questionRect.top < visibleTop) {
        window.scrollBy({
          top: questionRect.top - visibleTop,
          behavior: 'instant'
        });
      }
    });
  }

  // Keep the current reading position after formula rendering.
  if (window.MathJax?.typesetPromise) {
    window.MathJax.typesetPromise([m])
      .catch(error => {
        console.warn("MathJax rendering issue:", error);
      })
      .finally(() => {
        if (!m.isConnected || !spacer.isConnected) return;

        const readingPosition = m.scrollTop;
        updateScrollSpace();
        m.scrollTop = readingPosition;
      });
  }
}

/* Restore a previously saved conversation when reopening a patient. */

async function restoreChatHistory(p) {
  if (!p.conversationId || p.chatHistoryLoaded || p.chatHistoryLoading) return;

  p.chatHistoryLoading = true;

  try {
    const result = await apiRequest(
      `/api/patients/${encodeURIComponent(p.id)}/chat-history?conversation_id=${encodeURIComponent(p.conversationId)}`
    );

    const messages = result.messages || [];

    p.chat = messages
      .filter(message => message.role === 'user' || message.role === 'assistant')
      .map(message => ({
        r: message.role === 'user' ? 'u' : 'a',
        t: message.content || '',
        sources: normalizeChatSources(message.sources)
      }));

    p.chatHistoryLoaded = true;

    if (curr() === p && p.tab === 'ask') drawChat(p);

    console.log('Chat history restored:', messages.length);

  } catch (error) {
    console.error('Chat history restoration failed:', error);
    toast('Unable to restore previous chat history');
  } finally {
    p.chatHistoryLoading = false;
  }
}

/* Send a question to the real backend RAG chatbot. */

async function ask(p, question) {
  const q = question.trim();
  if (!q) return;

  if (q.length < 3) {
    toast('Please enter at least 3 characters');
    return;
  }

  if (q.length > 1000) {
    toast('Please keep your question under 1000 characters');
    return;
  }

  const pendingMessage = { typing: 1 };
  p.chat.push({ r: 'u', t: q }, pendingMessage);
  drawChat(p, true);

  try {
    const requestBody = { question: q, match_count: 5 };
    if (p.conversationId) requestBody.conversation_id = p.conversationId;

    const result = await apiRequest(
      `/api/patients/${encodeURIComponent(p.id)}/chat`,
      { method: 'POST', body: JSON.stringify(requestBody) }
    );

    console.log('RAG chatbot response:', result);

    if (result.conversation_id) {
      p.conversationId = result.conversation_id;
      sessionStorage.setItem(chatStorageKey(p.id), p.conversationId);
    }

    const assistantMessage = {
      r: 'a',
      t: result.answer || 'The assistant did not return an answer.',
      sources: normalizeChatSources(result.sources)
    };

    const pendingIndex = p.chat.indexOf(pendingMessage);
    if (pendingIndex !== -1) p.chat.splice(pendingIndex, 1, assistantMessage);
    else p.chat.push(assistantMessage);

    if (curr() === p && p.tab === 'ask') drawChat(p);

    if (result.saved === false) {
      toast('Answer received, but chat saving was not confirmed');
    }

  } catch (error) {
    console.error('RAG chatbot request failed:', error);
    const pendingIndex = p.chat.indexOf(pendingMessage);

    if (pendingIndex !== -1) {
      p.chat.splice(pendingIndex, 1, {
        r: 'a',
        t: `I couldn't process your question. ${error.message}`,
        sources: []
      });
    }

    if (curr() === p && p.tab === 'ask') drawChat(p);
    toast('Unable to get an answer from the assistant');
  }
}

/* ---------- Overlays ---------- */

const layer = () => $('#layer');

function open(html, cls = '') {
  close();
  const dialog = document.createElement('dialog');
  dialog.className = `ov ${cls}`;
  dialog.setAttribute('aria-labelledby', 'dialogTitle');
  dialog.innerHTML = `<div class="md">${html}</div>`;
  $('h2', dialog).id = 'dialogTitle';
  layer().append(dialog);
  dialog.addEventListener('click', event => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  document.body.style.overflow = 'hidden';
  dialog.showModal();
  return dialog;
}

function close() {
  const dialog = $('dialog', layer());
  if (!dialog) return;
  dialog.close();
  dialog.remove();
  document.body.style.overflow = '';
}

function toast(t) {
  const e = $('#toast');
  if (!e) return;
  e.textContent = t;
  e.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => e.classList.remove('on'), 2600);
}

const fld = (id, l, ph = '', t = 'text') =>
  `<label>${l}<input id="${id}" type="${t}" placeholder="${ph}"></label>`;

const foot = ok => `<footer>
  <button class="btn" data-act="close">Cancel</button>
  <button class="btn pri" data-act="${ok[0]}">${ok[1]}</button>
</footer>`;

function newPatient() {
  open(`<header><h2>New patient</h2>
    <p class="mut">Create a private demo patient record. Use fictional information only.</p></header>
    <div class="body">
      <div class="gh">Identity</div>
      <div class="f"><label>Full name *<input id="nm" placeholder="e.g. Anita Sharma" required><span class="err" id="nme"></span></label></div>
      <div class="f c3">
        ${fld('dob', 'Date of birth', '', 'date')}
        <label>Sex<select id="sx"><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option></select></label>
        <label>Blood group<select id="bg"><option>Unknown</option>${['A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'].map(b => `<option>${b}</option>`).join('')}</select></label>
      </div>
      <div class="gh">Contact</div>
      <div class="f c2">${fld('ph', 'Phone', '+91', 'tel')}${fld('em', 'Email', '', 'email')}</div>
      <div class="f">${fld('ad', 'Address')}</div>
      <div class="f c2">${fld('en', 'Emergency contact name', 'Name (relation)')}${fld('ep', 'Emergency contact phone', '', 'tel')}</div>
      <div class="gh">Medical baseline</div>
      <div class="f c2">${fld('al', 'Allergies', 'Comma separated, or “None known”')}${fld('co', 'Chronic conditions', 'Comma separated')}</div>
      <div class="f"><label>Current medications<textarea id="me" rows="3" placeholder="One per line — name, dose, frequency"></textarea></label></div>
      <div class="f c2">${fld('dc', 'Primary physician')}<label>Initial documents (optional)<input id="fl" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" multiple></label></div>
      <p class="note">Upload fictional demo documents only (PDF, JPEG, PNG or WEBP; up to 10 MB each).</p>
    </div>${foot(['create', 'Create patient'])}`, 'hs-patient-form');
}


function editPatient(p) {
  open(`<header><h2>Edit patient</h2>
    <p class="mut">Update this patient's personal and medical information.</p></header>
    <div class="body">
      <div class="gh">Identity</div>
      <div class="f"><label>Full name *<input id="pnm" required><span class="err" id="pnme"></span></label></div>
      <div class="f c3">
        ${fld('pdob', 'Date of birth', '', 'date')}
        <label>Sex<select id="psx"><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option></select></label>
        <label>Blood group<select id="pbg"><option value="Unknown">Unknown</option>${['A+', 'A\u2212', 'B+', 'B\u2212', 'AB+', 'AB\u2212', 'O+', 'O\u2212'].map(b => `<option>${b}</option>`).join('')}</select></label>
      </div>
      <div class="gh">Contact</div>
      <div class="f c2">${fld('pph', 'Phone', '+91', 'tel')}${fld('pem', 'Email', '', 'email')}</div>
      <div class="f">${fld('pad', 'Address')}</div>
      <div class="f c2">${fld('pen', 'Emergency contact name', 'Name (relation)')}${fld('pep', 'Emergency contact phone', '', 'tel')}</div>
      <div class="gh">Medical baseline</div>
      <div class="f c2">${fld('pal', 'Allergies', 'Comma separated')}${fld('pco', 'Chronic conditions', 'Comma separated')}</div>
      <div class="f"><label>Current medications<textarea id="pme" rows="3" placeholder="One medication per line"></textarea></label></div>
      <div class="f">${fld('pdc', 'Primary physician')}</div>
    </div>${foot(['updatepatient', 'Save changes'])}`, 'hs-patient-form');

  const values = {
    pnm: p.name,
    pdob: p.dob,
    psx: p.sex === 'Not specified' ? '' : p.sex,
    pbg: p.bg === 'Not specified' ? 'Unknown' : p.bg,
    pph: p.phone,
    pem: p.email,
    pad: p.address,
    pen: p.emerg === 'Not provided' ? '' : p.emerg,
    pep: p.ephone,
    pal: p.allergies.join(', '),
    pco: p.cond.join(', '),
    pme: p.meds.join('\n'),
    pdc: p.doc === 'Not specified' ? '' : p.doc
  };

  Object.entries(values).forEach(([id, value]) => {
    const field = $('#' + id);
    if (field) field.value = value || '';
  });
}

function addNote(p) {
  open(`<header><h2>Add visit note</h2></header>
    <div class="body">
      <div class="f c2">${fld('nd', 'Date', '', 'date')}${fld('nt', 'Title', 'e.g. Follow-up')}</div>
      <div class="f">${fld('ndr', 'Doctor', p.doc)}<label>Notes<textarea id="nb" rows="5"></textarea></label></div>
    </div>${foot(['savenote', 'Save note'])}`, 'hs-note-form');
  const today = new Date();
  $('#nd').value = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
}

function editNote(p, noteId) {
  const note = p.notes.find(n => String(n.id) === String(noteId));
  if (!note) {
    toast('Visit note not found');
    return;
  }

  editingNoteId = note.id;
  open(`<header><h2>Edit visit note</h2></header>
    <div class="body">
      <div class="f c2">${fld('nd', 'Date', '', 'date')}${fld('nt', 'Title', 'Visit title')}</div>
      <div class="f">${fld('ndr', 'Doctor', '')}<label>Notes<textarea id="nb" rows="5"></textarea></label></div>
    </div>${foot(['updatenote', 'Update note'])}`, 'hs-note-form');

  $('#nd').value = note.date || '';
  $('#nt').value = note.title || '';
  $('#ndr').value = note.doctor === 'Not specified' ? '' : (note.doctor || '');
  $('#nb').value = note.body || '';
}

async function uploadDocuments(patientId, files, button) {
  const uploaded = [];
  let failures = 0;
  for (const file of files) {
    if (!button.isConnected) break;
    const body = new FormData();
    body.append('file', file);
    try {
      const result = await apiRequest(`/api/patients/${encodeURIComponent(patientId)}/documents`, {
        method: 'POST', body
      });
      const doc = result.document;
      uploaded.push(mapBackendDocument({
        ...doc,
        indexing_status: doc.indexing_status || (result.indexing_scheduled ? 'pending' : 'unknown'),
        can_retry: true,
        extraction_status: result.extraction_scheduled ? 'queued' : 'pending',
        extraction_scheduled: result.extraction_scheduled === true
      }));
    } catch {
      failures++;
    }
  }
  if (button.isConnected) {
    toast(failures
      ? `${uploaded.length} uploaded, ${failures} failed. Select the failed files to retry.`
      : `${uploaded.length} ${uploaded.length === 1 ? 'file' : 'files'} uploaded.`);
  }
  return uploaded;
}

function upload() {
  open(`<header><h2>Upload files</h2></header>
    <div class="body"><div class="f">

      <label>Choose documents<input id="uf" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" multiple></label>
    </div><p class="note">Fictional demo documents only. PDF, JPEG, PNG or WEBP; up to 10 MB each.</p></div>
    ${foot(['savefiles', 'Upload'])}`, 'hs-upload-form');
}

/* ---------- Secure document preview ---------- */

async function renderPdf(dialog, url, signal, fail) {
  const base = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/';
  const pdf = await import(base + 'pdf.min.mjs');
  if (!dialog.open) return;
  pdf.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
  const task = pdf.getDocument({url, isEvalSupported:false, enableXfa:false});
  signal.addEventListener('abort', () => task.destroy(), {once:true});
  const doc = await task.promise;
  if (!dialog.open) return;

  const content = $('#previewContent', dialog);
  const footer = $('footer', dialog);
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  const controls = document.createElement('div');
  controls.className = 'hs-pdf-controls';
  controls.innerHTML = `<button class="btn" aria-label="Previous page">‹</button>
    <span role="status"></span><button class="btn" aria-label="Next page">›</button>
    <button class="btn" aria-label="Zoom out">−</button><button class="btn" aria-label="Zoom in">+</button>`;
  const [previous, next, smaller, larger] = controls.querySelectorAll('button');
  const pageLabel = $('span', controls);
  if (doc.numPages === 1) previous.hidden = next.hidden = true;
  footer.prepend(controls);
  content.replaceChildren(canvas);
  let number = 1;
  let zoom = 1;

  async function draw() {
    controls.querySelectorAll('button').forEach(button => button.disabled = true);
    pageLabel.textContent = `Page ${number} of ${doc.numPages}`;
    const page = await doc.getPage(number);
    if (!dialog.open) return;
    const width = page.getViewport({scale:1}).width;
    const scale = (content.clientWidth - 24) / width * zoom;
    const viewport = page.getViewport({scale});
    const density = Math.min(devicePixelRatio, 2, Math.sqrt(12000000 / (viewport.width * viewport.height)));
    canvas.width = Math.ceil(viewport.width * density);
    canvas.height = Math.ceil(viewport.height * density);
    canvas.style.width = viewport.width + 'px';
    canvas.setAttribute('aria-label', `Page ${number} of ${doc.numPages}`);
    await page.render({
      canvasContext: canvas.getContext('2d'), viewport,
      transform: [density, 0, 0, density, 0, 0]
    }).promise;
    content.scrollTo(0, 0);
    previous.disabled = number === 1;
    next.disabled = number === doc.numPages;
    smaller.disabled = zoom <= 0.75;
    larger.disabled = zoom >= 3;
  }
  previous.onclick = () => { number--; draw().catch(fail); };
  next.onclick = () => { number++; draw().catch(fail); };
  smaller.onclick = () => { zoom -= 0.25; draw().catch(fail); };
  larger.onclick = () => { zoom += 0.25; draw().catch(fail); };
  await draw();
}

async function preview(p, id, kind) {
  const source = src(p).find(item => String(item.id) === String(id) && item.kind === kind);
  if (!source) {
    toast('Document not found');
    return;
  }

  const note = source.kind === 'NOTE';
  const dialog = open(`<header>
      <div><h2>${esc(source.name)}</h2>
        <p class="mut">${esc(source.sub || source.type || 'Document')} · ${fd(source.date)}</p>
      </div>
      <button class="btn" data-act="close" autofocus>Close</button>
    </header>
    <div class="body" id="previewContent">
      ${note ? `<article class="hs-note-text">${esc(source.body)}</article>`
        : '<p role="status">Preparing preview…</p>'}
    </div>
    ${note ? '' : '<footer hidden><a class="btn" target="_blank" rel="noopener noreferrer">Open original</a></footer>'}`, 'dr');
  if (note) return;

  const content = $('#previewContent', dialog);
  const controller = new AbortController();
  dialog.addEventListener('close', () => controller.abort(), {once:true});
  const fail = () => {
    if (!dialog.open) return;
    controller.abort();
    $('.hs-pdf-controls', dialog)?.remove();
    content.innerHTML = '<p role="alert">Unable to display this report. <button class="hs-retry">Retry</button></p>';
    $('.hs-retry', content).onclick = () => preview(p, id, kind);
  };
  try {
    const result = await apiRequest(
      `/api/patients/${encodeURIComponent(p.id)}/documents/${encodeURIComponent(id)}/download`,
      {signal: controller.signal}
    );
    if (!dialog.open) return;
    const url = new URL(result.download_url);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid report link');
    const footer = $('footer', dialog);
    $('a', footer).href = url.href;
    footer.hidden = false;
    const extension = source.ext.toLowerCase();
    if (source.mime_type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
      const image = new Image();
      image.alt = source.name;
      image.onerror = fail;
      image.src = url.href;
      const zoom = document.createElement('button');
      zoom.className = 'btn';
      zoom.textContent = 'Actual size';
      zoom.onclick = () => {
        const enlarged = content.classList.toggle('hs-actual-size');
        zoom.textContent = enlarged ? 'Fit to panel' : 'Actual size';
      };
      footer.prepend(zoom);
      content.replaceChildren(image);
    } else if (source.mime_type === 'application/pdf' || extension === 'pdf') {
      await renderPdf(dialog, url.href, controller.signal, fail);
    } else {
      content.textContent = 'Use Open original to view this file.';
    }
  } catch {
    fail();
  }
}

/* ---------- AI document analysis ---------- */

function analysisModalHeader(fileName, subtitle = '') {
  return `<header><h2 style="font-size:22px;overflow-wrap:anywhere">AI document analysis</h2>
    <p class="mut">${esc(fileName)}${subtitle ? ' · ' + esc(subtitle) : ''}</p></header>`;
}

function safeAnalysisMarkdown(value) {
  const text = String(value || '');
  return window.marked && window.DOMPurify ? window.DOMPurify.sanitize(window.marked.parse(text), {USE_PROFILES:{html:true}}) : esc(text);
}
function typesetAnalysis() {
  const modal = $('.md');
  if (modal && window.MathJax?.typesetPromise) window.MathJax.typesetPromise([modal]).catch(() => {});
}
function renderAnalysisResult(result, fileName) {
  const summary = result.document_summary || result.analysis_text || result.summary || 'The analysis endpoint did not return a summary.';
  const model = result.ai_model || result.model_name || 'Not provided';
  const disclaimer = result.disclaimer || 'This AI-generated summary is for informational support only. It is not a medical diagnosis or a substitute for professional medical advice.';

  return `${analysisModalHeader(fileName, 'Analysis result')}
    <div class="body" id="analysisContent">
      <div class="box" style="margin:0 0 16px"><h3 class="lbl">Document summary</h3>
        <div class="answer-text">${safeAnalysisMarkdown(summary)}</div></div>
      <div class="box" style="margin:0 0 16px"><h3 class="lbl">AI model</h3><p>${esc(model)}</p></div>
      <div class="box" style="margin:0"><h3 class="lbl">Important disclaimer</h3>
        <p style="white-space:pre-wrap;line-height:1.6">${esc(disclaimer)}</p></div>
      ${result.analysis_id ? `<p class="note" style="margin-top:12px">Saved analysis ID: ${esc(result.analysis_id)}</p>` : ''}
    </div>${foot(['close', 'Close'])}`;
}

async function analyzeDocument(p, documentId) {
  const file = p.files.find(f => String(f.id) === String(documentId));
  if (!file) {
    toast('Document not found');
    return;
  }

  const dialog = open(`${analysisModalHeader(file.name, 'Please wait')}
    <div class="body" id="analysisContent"><p role="status">Analyzing this report…</p></div>${foot(['close', 'Close'])}`);

  try {
    const result = await apiRequest(
      `/api/patients/${encodeURIComponent(p.id)}/documents/${encodeURIComponent(documentId)}/analyze`,
      { method: 'POST' }
    );
    console.log('AI document analysis completed:', result);
    if (!dialog.open) return;
    $('.md', dialog).innerHTML = renderAnalysisResult(result, file.name);
    $('h2', dialog).id = 'dialogTitle';
    $('[data-act="close"]', dialog).focus();
    typesetAnalysis();
    toast('Document analysis completed and saved');
  } catch (error) {
    console.error('AI document analysis failed:', error);
    if (!dialog.open) return;
    const content = $('#analysisContent', dialog);
    if (content) {
      content.innerHTML = `<p class="err">Unable to analyze this document.</p><p class="mut">${esc(error.message)}</p><p class="note">You can close this window and try again.</p>`;
    }
    toast('AI document analysis failed');
  }
}

/* ---------- Saved AI analysis history ---------- */

function formatAnalysisDate(value) {
  if (!value) return 'Date not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date not available';
  return date.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

async function loadDocumentAnalysisHistory(p, documentId) {
  const file = p.files.find(f => String(f.id) === String(documentId));
  if (!file) {
    toast('Document not found');
    return;
  }

  const dialog = open(`${analysisModalHeader(file.name, 'Saved analysis history')}
    <div class="body" id="analysisHistoryContent"><p class="mut">Loading saved analyses...</p></div>
    ${foot(['close', 'Close'])}`);

  try {
    const result = await apiRequest(
      `/api/patients/${encodeURIComponent(p.id)}/documents/${encodeURIComponent(documentId)}/analyses`
    );
    if (!dialog.open) return;
    const content = $('#analysisHistoryContent', dialog);
    if (!content) return;
    const analyses = result.analyses || [];

    if (!analyses.length) {
      content.innerHTML = `<p class="mut">No saved analyses found for this document yet.</p><p class="note">Select Analyze to generate and save the first AI analysis.</p>`;
      return;
    }

    content.innerHTML = `<p class="mut" style="margin-bottom:16px">${analyses.length} saved analysis${analyses.length === 1 ? '' : 'es'} · Newest first</p>
      ${analyses.map((item, index) => `<div class="box" style="margin:0 0 14px">
        <h3 class="lbl">Analysis ${analyses.length - index}</h3>
        <p class="meta" style="margin-bottom:12px">${esc(formatAnalysisDate(item.created_at))}</p>
        <div class="answer-text">${safeAnalysisMarkdown(item.analysis_text || 'No analysis text was saved.')}</div>
        <div class="sec">AI model</div><p>${esc(item.model_name || 'Not provided')}</p>
      </div>`).join('')}
      <p class="note">These are previously saved results. Opening this history does not run Gemini again.</p>`;
    typesetAnalysis();
  } catch (error) {
    console.error('Unable to load analysis history:', error);
    if (!dialog.open) return;
    const content = $('#analysisHistoryContent', dialog);
    if (content) content.innerHTML = `<p class="err">Unable to load saved analyses.</p><p class="mut">${esc(error.message)}</p>`;
    toast('Unable to load analysis history');
  }
}

/* ---------- Backend API & Authentication ---------- */

const API_BASE = (window.HEALTHSPHERE_CONFIG?.API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
let authToken = sessionStorage.getItem('hs_access_token') || '';
const patientScripts = new Map();

function loadPatientScript(url) {
  if (!patientScripts.has(url)) {
    const script = document.createElement('script');
    script.src = url;
    patientScripts.set(url, new Promise(resolve => {
      script.onload = resolve;
      script.onerror = () => {
        patientScripts.delete(url);
        resolve();
      };
      document.head.append(script);
    }));
  }
  return patientScripts.get(url);
}

function loadReportTools() {
  return Promise.all([
    loadPatientScript('https://cdn.jsdelivr.net/npm/marked@15.0.12/marked.min.js'),
    loadPatientScript('https://cdn.jsdelivr.net/npm/dompurify@3.2.6/dist/purify.min.js'),
    loadPatientScript('https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-mml-chtml.js')
  ]);
}

async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401 && headers.Authorization === `Bearer ${authToken}` && authToken) {
    logout();
    toast('Your session has expired. Please sign in again.');
  }
  if (!response.ok) throw new Error(result.detail || result.message || 'Something went wrong');
  return result;
}

let authBusy = false;
function showAuth(mode = 'login', emailValue = '', notice = '') {
  const signup = mode === 'signup';
  close();
  document.body.classList.add('hs-auth-page');
  $('#app').innerHTML = `<section class="hs-auth-layout">
    <aside class="hs-auth-brand"><div class="hs-auth-logo"><img class="logo" src="healthsphere.svg" alt=""> HealthSphere</div>
      <div class="hs-auth-intro"><h1>Patient records, reports and visit notes.</h1>
        <p>Open a patient’s file, review their reports and ask questions about their documents.</p>
      </div>
      <small>Demo workspace. Use fictional patient data only.</small></aside>
    <div class="hs-auth-main"><form id="authForm" class="hs-auth-form">
      <h2>${signup ? 'Create an account' : 'Sign in'}</h2>
      <label for="authEmail">Email address</label><input id="authEmail" type="email" name="email" autocomplete="username" autocapitalize="none" placeholder="you@example.com" required>
      <label for="authPassword">Password</label><div class="hs-auth-password"><input id="authPassword" type="password" name="password" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="Enter your password" minlength="8" maxlength="128" required><button type="button" id="authReveal" aria-label="Show password" title="Show password"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/><path class="hs-eye-slash" d="M3 3l18 18"/></svg></button></div>
      ${signup ? '<small class="mut">Use at least 8 characters.</small>' : ''}
      <p id="authError" class="err" role="alert"></p><p id="authNotice" role="status"></p>
      <button class="btn pri" type="submit" id="authSubmit">${signup ? 'Create account' : 'Sign in'}</button>
      <div class="hs-auth-switch">${signup ? 'Already have an account?' : 'New to HealthSphere?'} <button type="button" id="authToggle">${signup ? 'Sign in' : 'Create an account'}</button></div>
    </form></div></section>`;
  window.scrollTo(0, 0);
  $('#authEmail').value = emailValue;
  $('#authNotice').textContent = notice;
  $('#authReveal').addEventListener('click', () => {
    const input = $('#authPassword'), reveal = $('#authReveal');
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    reveal.classList.toggle('is-visible', visible);
    reveal.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    reveal.title = visible ? 'Hide password' : 'Show password';
  });
  $('#authToggle').addEventListener('click', () => {
    if (!authBusy) showAuth(signup ? 'login' : 'signup', $('#authEmail').value);
  });
  const form = $('#authForm');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (authBusy) return;
    const email = $('#authEmail').value.trim(), password = $('#authPassword').value;
    const submit = $('#authSubmit'), toggle = $('#authToggle'), errorElement = $('#authError');
    authBusy = true;
    submit.disabled = toggle.disabled = true;
    submit.textContent = signup ? 'Creating account…' : 'Signing in…';
    const status = $('#authNotice');
    status.textContent = '';
    const slowRequest = setTimeout(() => {
      status.textContent = 'The server is taking longer than usual. Please keep this page open.';
    }, 5000);
    errorElement.textContent = '';
    try {
      const credentials = {
        method: 'POST', body: JSON.stringify({email, password}), signal: AbortSignal.timeout(90000)
      };
      if (signup) {
        const result = await apiRequest('/api/auth/signup', credentials);
        showAuth('login', email, result.message || 'Account request submitted. Check your email if confirmation is required.');
        return;
      }
      const result = await apiRequest('/api/auth/login', credentials);
      if (!result.access_token) throw new Error('Login did not return a session.');
      sessionStorage.setItem('hs_access_token', result.access_token);
      authToken = result.access_token;
      P.length = 0;
      history.replaceState(null, '', '#/dashboard');
      route();
    } catch (error) {
      if (form.isConnected) {
        status.textContent = '';
        errorElement.textContent = error.name === 'TimeoutError' || error instanceof TypeError
          ? 'Unable to reach the server. Check your connection and try again.'
          : error.message;
      }
    } finally {
      clearTimeout(slowRequest);
      authBusy = false;
      if (form.isConnected) { submit.disabled = toggle.disabled = false; submit.textContent = signup ? 'Create account' : 'Sign in'; }
    }
  });
}

function logout() {
  stopReadinessPolling();
  P.splice(0, P.length);
  authToken = '';
  sessionStorage.removeItem('hs_access_token');
  history.replaceState(null, '', '#/');
  route();
}

/* ---------- State & Routing ---------- */

const curr = () => {
  const match = location.hash.match(/^#\/patient\/([^/]+)/);
  if (!match) return null;
  const patientId = decodeURIComponent(match[1]);
  return P.find(p => p.id === patientId) || null;
};

let routeRequestId = 0;

async function route() {
  stopReadinessPolling();
  close();
  const currentRequest = ++routeRequestId;

  if (!authToken) {
    hsShell(null);
    if (!$('#authForm')) showAuth('login');
    return;
  }

  document.body.classList.remove('hs-auth-page');
  const match = location.hash.match(/^#\/patient\/([^/]+)/);
  hsShell(match || location.hash === "#/patients" ? "patients" : "dashboard");
  if (!match) {
    if (location.hash === '#/patients') {
      $('#app').innerHTML = '<section class="wrap" role="status">Loading patients…</section>';
      try {
        await loadPatients();
        if (currentRequest === routeRequestId) home();
      } catch {
        if (currentRequest !== routeRequestId) return;
        $('#app').innerHTML = '<section class="wrap" role="alert">Unable to load patients. <button class="btn" id="retryPatients">Retry</button></section>';
        $('#retryPatients').onclick = route;
      }
    } else hsDashboard();
    scrollTo(0, 0);
    return;
  }

  const patientId = decodeURIComponent(match[1]);
  $('#app').innerHTML = `<section class="wrap"><a class="back" href="#/patients">${ic.back} All patients</a>
    <div class="box" style="margin-top:24px;text-align:center;padding:40px"><p class="mut">Loading patient record...</p></div></section>`;

  try {
    const reportTools = loadReportTools();
    const patient = await loadPatientDetails(patientId);
    if (currentRequest !== routeRequestId) return;
    if (!location.hash.includes(encodeURIComponent(patientId))) return;
    detail(patient);
    reportTools.then(() => {
      if (curr() === patient && patient.tab === 'ask' && patient.chat.length) drawChat(patient);
    });
    scrollTo(0, 0);
  } catch (error) {
    console.error('Unable to load patient details:', error);
    if (currentRequest !== routeRequestId) return;
    $('#app').innerHTML = `<section class="wrap"><a class="back" href="#/patients">${ic.back} All patients</a>
      <div class="box" style="margin-top:24px"><h2>Unable to load patient</h2>
      <p class="mut">${esc(error.message)}</p><button class="btn pri" onclick="location.hash='#/patients'">Return to patients</button></div></section>`;
    toast('Unable to load patient record');
  }
}

addEventListener('hashchange', route);
const list = v => v.split(',').map(x => x.trim()).filter(Boolean);

/* ---------- Click events ---------- */

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  const p = curr();

  ({
    close,
    logout,
    new: newPatient,
    addnote: () => addNote(p),
    upload,
    deletepatient: () => showDeletePatientConfirmation(b.dataset.id),
    confirmdeletepatient: () => deletePatient(b.dataset.id, b),
    editpatient: () => { if (p) editPatient(p); },

    tab: () => {
      if (!p) return;
      if (p.tab === b.dataset.v) return;
      p.tab = b.dataset.v;
      showPatientTab(p);
      b.focus({preventScroll:true});
    },

    chip: () => { if (p) ask(p, b.dataset.q); },

    send: () => {
      if (!p) return;
      const t = $('#ta');
      if (!t) return;
      const question = t.value;
      t.value = '';
      t.style.height = '';
      ask(p, question);
    },

    src: () => { if (p) preview(p, b.dataset.id, b.dataset.k); },

    extractobservations: () => { if(p) retryExtraction(p,b.dataset.id); },
    retryindex: () => { if (p) retryIndexing(p, b.dataset.id); },
    analyze: () => { if (p) analyzeDocument(p, b.dataset.id); },

    history: () => { if (p) loadDocumentAnalysisHistory(p, b.dataset.id); },

    cite: () => {
      if (!p) return;
      const documentId = b.dataset.id;
      if (!documentId) {
        toast('Source document ID is unavailable');
        return;
      }
      const file = p.files.find(f => String(f.id) === String(documentId));
      if (!file) {
        toast('The cited document is not available in this patient workspace');
        return;
      }
      preview(p, file.id, file.ext);
    },

    chunkcite: () => {
      if (!p) return;
      const sourceIndex = Number(b.dataset.source);
      const chunkIndex = Number(b.dataset.chunk);

      const message = p.chat[Number(b.closest('[data-message-index]')?.dataset.messageIndex)];

      if (!message) {
        toast('Citation details are unavailable in this conversation');
        return;
      }

      showChunkCitation(p, message.sources, sourceIndex, chunkIndex);
    },

    create: async () => {
      const n = $('#nm').value.trim();
      if (!n) {
        $('#nme').textContent = 'Enter the patient’s full name.';
        $('#nm').focus();
        return;
      }

      const createButton = b;
      createButton.disabled = true;
      createButton.textContent = 'Saving...';

      try {
        const patientData = {
          full_name: n,
          date_of_birth: $('#dob').value || null,
          gender: $('#sx').value || null,
          blood_group: $('#bg').value === 'Unknown' ? null : $('#bg').value,
          phone: $('#ph').value.trim() || null,
          email: $('#em').value.trim() || null,
          address: $('#ad').value.trim() || null,
          emergency_contact_name: $('#en').value.trim() || null,
          emergency_contact_phone: $('#ep').value.trim() || null,
          primary_physician: $('#dc').value.trim() || null,
          allergies: list($('#al').value),
          medical_conditions: list($('#co').value),
          medications: $('#me').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean),
          notes: null
        };

        const files = [...$('#fl').files];
        const result = await apiRequest('/api/patients/', {
          method: 'POST', body: JSON.stringify(patientData)
        });

        if (!createButton.isConnected) return;
        const patientId = result.patient.id;
        if (files.length) {
          createButton.textContent = 'Uploading…';
          await uploadDocuments(patientId, files, createButton);
        }
        if (!createButton.isConnected) return;
        close();
        location.hash = '#/patient/' + encodeURIComponent(patientId);
        if (!files.length) toast('Patient created successfully');
      } catch (error) {
        console.error('Patient creation failed:', error);
        if (!createButton.isConnected) return;
        $('#nme').textContent = error.message;
        toast('Unable to create patient');
        createButton.disabled = false;
        createButton.textContent = 'Create patient';
      }
    },

    updatepatient: async () => {
      const name = $('#pnm').value.trim();

      if (name.length < 2) {
        $('#pnme').textContent = 'Enter a valid full name (at least 2 characters).';
        $('#pnm').focus();
        return;
      }

      const saveButton = b;
      saveButton.disabled = true;
      saveButton.textContent = 'Saving...';

      try {
        const patientData = {
          full_name: name,
          date_of_birth: $('#pdob').value || null,
          gender: $('#psx').value || null,
          blood_group: $('#pbg').value === 'Unknown' ? null : $('#pbg').value,
          phone: $('#pph').value.trim() || null,
          email: $('#pem').value.trim() || null,
          address: $('#pad').value.trim() || null,
          emergency_contact_name: $('#pen').value.trim() || null,
          emergency_contact_phone: $('#pep').value.trim() || null,
          primary_physician: $('#pdc').value.trim() || null,
          allergies: list($('#pal').value),
          medical_conditions: list($('#pco').value),
          medications: $('#pme').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
        };

        await apiRequest(`/api/patients/${encodeURIComponent(p.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(patientData)
        });

        const updatedPatient = await loadPatientDetails(p.id);
        if (!updatedPatient || curr() !== updatedPatient) return;
        updatedPatient.tab = 'profile';

        close();
        detail(updatedPatient);
        toast('Patient details updated successfully');
      } catch (error) {
        console.error('Patient update failed:', error);
        const errorElement = $('#pnme');
        if (errorElement) errorElement.textContent = error.message;
        toast('Unable to update patient details');
        saveButton.disabled = false;
        saveButton.textContent = 'Save changes';
      }
    },

    savenote: async () => {
      if (!p) return;
      const t = $('#nt').value.trim();
      if (!t) {
        $('#nt').focus();
        toast('Please enter a note title');
        return;
      }

      const visitDate = $('#nd').value;
      const doctor = $('#ndr').value.trim();
      const body = $('#nb').value.trim();

      if (!visitDate) {
        $('#nd').focus();
        toast('Please select a visit date');
        return;
      }

      try {
        await apiRequest(`/api/patients/${encodeURIComponent(p.id)}/notes/`, {
          method: 'POST',
          body: JSON.stringify({
            title: t, visit_date: visitDate, doctor: doctor || null,
            body: body || 'No details entered.'
          })
        });
        const updatedPatient = await loadPatientDetails(p.id);
        if (!updatedPatient || curr() !== updatedPatient) return;
        close();
        detail(updatedPatient);
        toast('Visit note saved successfully');
        console.log('Visit note saved to database');
      } catch (error) {
        console.error('Visit note save failed:', error);
        toast(error.message || 'Failed to save visit note');
      }
    },

    editnote: () => { if (p) editNote(p, b.dataset.id); },

    updatenote: async () => {
      if (!p) return;
      const title = $('#nt').value.trim();
      const visitDate = $('#nd').value;
      const doctor = $('#ndr').value.trim();
      const body = $('#nb').value.trim();

      if (!title) {
        $('#nt').focus();
        toast('Please enter a note title');
        return;
      }
      if (!visitDate) {
        $('#nd').focus();
        toast('Please select a visit date');
        return;
      }
      if (!editingNoteId) {
        toast('No visit note selected');
        return;
      }

      try {
        await apiRequest(`/api/patients/${encodeURIComponent(p.id)}/notes/${encodeURIComponent(editingNoteId)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title, visit_date: visitDate, doctor: doctor || null,
            body: body || 'No details entered.'
          })
        });
        const updatedPatient = await loadPatientDetails(p.id);
        if (!updatedPatient || curr() !== updatedPatient) return;
        editingNoteId = null;
        close();
        detail(updatedPatient);
        toast('Visit note updated successfully');
        console.log('Visit note updated in database');
      } catch (error) {
        console.error('Visit note update failed:', error);
        toast(error.message || 'Failed to update visit note');
      }
    },

    deletenote: async () => {
      if (!p) return;
      const noteId = b.dataset.id;
      if (!confirm('Are you sure you want to delete this visit note?')) return;

      try {
        await apiRequest(`/api/patients/${encodeURIComponent(p.id)}/notes/${encodeURIComponent(noteId)}`, { method: 'DELETE' });
        const updatedPatient = await loadPatientDetails(p.id);
        if (!updatedPatient || curr() !== updatedPatient) return;
        editingNoteId = null;
        detail(updatedPatient);
        toast('Visit note deleted successfully');
        console.log('Visit note deleted from database');
      } catch (error) {
        console.error('Visit note deletion failed:', error);
        toast(error.message || 'Failed to delete visit note');
      }
    },

    savefiles: async () => {
      if (!p) return;
      const fs = [...$('#uf').files];
      if (!fs.length) {
        $('#uf').focus();
        toast('Please select at least one file');
        return;
      }

      b.disabled = true;
      b.textContent = 'Uploading…';
      const uploaded = await uploadDocuments(p.id, fs, b);
      if (!b.isConnected || curr() !== p) return;
      p.files.push(...uploaded);
      if (uploaded.length) p.upd = 'just now';
      close();
      detail(p);
    }
  }[a] || (() => {}))();
});

/* ---------- Input and keyboard events ---------- */

document.addEventListener('input', e => {
  if (e.target.id === 'q') drawList();
  if (e.target.id === 'ta') {
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px';
  }
});

document.addEventListener('keydown', e => {
  if (e.target.id === 'ta' && e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    $('[data-act=send]')?.click();
  }

  const t = e.target.closest?.('.tab');
  if (t && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    e.preventDefault();
    const all = [...document.querySelectorAll('.tab')];
    const i = all.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1);
    all[(i + all.length) % all.length].click();
  }
});

/* ---------- Start application ---------- */

route();

/* Patient analytics — read-only, scoped to the active workspace. */
async function loadAnalytics(p) {
  const host = $('#analyticsPane'), token = authToken;
  const periodValue=$('#haPeriod')?.value || "all", categoryValue=$('#haCategory')?.value || "";
  const savedFilters = {metric:$('#haMetric')?.value||'', from:$('#haFrom')?.value||'', to:$('#haTo')?.value||''};
  const request = Symbol(); p.analyticsRequest=request;
  if (!host) return;
  const active = () => p.analyticsRequest===request && host.isConnected && authToken === token && curr()?.id === p.id && p.tab === 'analytics';
  host.innerHTML = '<p class="mut">Loading health analytics…</p>';
  try {
    await loadPatientScript('https://cdn.jsdelivr.net/npm/echarts@5.6.0/dist/echarts.min.js');
    if (!active()) return;
    let offset = 0, rows = [];
    do {
      const result = await apiRequest(`/api/patients/${encodeURIComponent(p.id)}/analytics/observations?offset=${offset}&limit=500`);
      if (!active()) return;
      if (!Array.isArray(result.observations)) throw new Error('Invalid analytics response');
      rows.push(...result.observations);
      const next = result.next_offset;
      if (next !== null && (!Number.isInteger(next) || next <= offset)) throw new Error('Invalid pagination');
      offset = next;
    } while (offset !== null);
    rows = rows.filter(r => r.patient_id === p.id && r.review_status !== 'rejected' && typeof r.value === 'number' && Number.isFinite(r.value) && /^\d{4}-\d{2}-\d{2}$/.test(r.observation_date) && Number.isFinite(Date.parse(r.observation_date)));
    if (!active()) return;
    host.classList.remove('box');
    host.innerHTML = `<div class="box ha-head"><div><h2>Health analytics</h2><p class="mut">Measurements across medical reports</p></div><div class="ha-controls"><label><span>Period</span><select id="haPeriod"><option value="3">Last 3 months</option><option value="6">Last 6 months</option><option value="12">Last 12 months</option><option value="all" selected>All records</option><option value="custom">Custom dates</option></select></label><label><span>Category</span><select id="haCategory"><option value="">All categories</option></select></label><label><span>Measurement</span><select id="haMetric"><option value="">All measurements</option></select></label><button class="btn" id="haRefresh">Refresh</button></div><div id="haDates" class="ha-controls" hidden><label><span>From</span><input type="date" id="haFrom"></label><label><span>To</span><input type="date" id="haTo"></label></div></div><div id="haResults"></div><p class="note">Unverified extracted measurements; verify against original reports. Missing readings are not estimated.</p>`;
    const category = $('#haCategory', host);
    for (const name of [...new Set(rows.map(r => r.category))].sort()) { const opt = document.createElement('option'); opt.value = name; opt.textContent = String(name).replace(/_/g," ").replace(/^./,c=>c.toUpperCase()); category.append(opt); }
    $('#haPeriod',host).value=periodValue;
    if([...category.options].some(o=>o.value===categoryValue)) category.value=categoryValue;
    const metric=$('#haMetric',host), from=$('#haFrom',host), to=$('#haTo',host);
    for(const r of rows){const key=['systolic_bp','diastolic_bp'].includes(r.metric_code)?'bp':r.metric_code;if([...metric.options].some(o=>o.value===key))continue;const o=document.createElement('option');o.value=key;o.textContent=key==='bp'?'Blood pressure':r.metric_name;metric.append(o);}
    metric.value=savedFilters.metric;from.value=savedFilters.from;to.value=savedFilters.to;
    let page = 0;
    const pageSize = 5;
    let filterGeneration=0, cachedKey=null, cachedData=null;
    const render = async () => {
      if (!active()) return;
      const generation=++filterGeneration;
      const period = $('#haPeriod', host).value;
      $('#haDates',host).hidden=period!=='custom';
      const now=new Date(), today=now.toISOString().slice(0,10);
      const cutoff=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-Number(period||0),1));
      if(period!=='all'&&period!=='custom') cutoff.setUTCDate(Math.min(now.getUTCDate(),new Date(Date.UTC(cutoff.getUTCFullYear(),cutoff.getUTCMonth()+1,0)).getUTCDate()));
      const lower=period==='custom'?from.value:period==='all'?'':cutoff.toISOString().slice(0,10), upper=period==='custom'?to.value:period==='all'?'':today;
      const resultHost=$('#haResults',host);
      if(lower&&upper&&lower>upper){resultHost.innerHTML='<p role="alert">Start date must be on or before end date.</p>';return;}
      const params=new URLSearchParams();
      if(lower)params.set('start_date',lower);if(upper)params.set('end_date',upper);
      if(category.value)params.set('category',category.value);
      if(metric.value&&metric.value!=='bp')params.set('metric_code',metric.value);
      const key=params.toString();
      try {
      let data=cachedData;
      if(cachedKey!==key||!data){
        resultHost.innerHTML='<p class="mut">Loading filtered measurements…</p>';
        data=await apiRequest(`/api/patients/${encodeURIComponent(p.id)}/analytics/trends?${key}`);
        if(!active()||generation!==filterGeneration)return;
        if(!Array.isArray(data.series)||!Array.isArray(data.blood_pressure_pairs)||!data.series.every(g=>Array.isArray(g.points)))throw new Error('Invalid trend response');
        cachedKey=key;cachedData=data;
      }
      const evidence=new Map(rows.map(r=>[r.id,r.source_text]));
      const series=data.series.filter(g=>metric.value!=='bp'||['systolic_bp','diastolic_bp'].includes(g.metric_code));
      const summaries=new Map();
      const ordered=series.map(g=>{const points=g.points.map(r=>({...r,source_text:evidence.get(r.id)||''}));summaries.set(points,g);return points;}).filter(g=>g.length);
      const selected=ordered.flat();
      const priority=['fasting_glucose','hba1c','systolic_bp','diastolic_bp','body_weight'];
      const rank=g=>{const i=priority.indexOf(g[0].metric_code);return i<0?99:i;};
      ordered.sort((a,b)=>rank(a)-rank(b)||a[0].metric_name.localeCompare(b[0].metric_name));
      const paired=new Map();
      const sys=ordered.find(g=>g[0].metric_code==='systolic_bp'&&g[0].unit==='mmHg'),dia=ordered.find(g=>g[0].metric_code==='diastolic_bp'&&g[0].unit==='mmHg');
      const pairs=data.blood_pressure_pairs;
      if(sys&&dia&&pairs.length===sys.length&&pairs.length===dia.length&&new Set(pairs.map(x=>x.observation_date)).size===pairs.length&&pairs.every(x=>sys.some(r=>r.id===x.systolic.id)&&dia.some(r=>r.id===x.diastolic.id)))paired.set(sys,dia);
      const hidden=new Set(paired.values());
      const displays=ordered.filter(g=>!hidden.has(g));
      const cards=displays.map(g=>{
        const d=paired.get(g), summary=summaries.get(g), otherSummary=summaries.get(d), latest=summary.latest, last=g.at(-1);
        const other=otherSummary?.latest;
        const change=summary.change!=null&&(!d||otherSummary.change!=null);
        return `<article class="box ha-card"><h3>${d?'Blood pressure':esc(last.metric_name)}</h3><div class="ha-value">${latest?esc(latest.value):'Multiple readings'}${latest&&other?'/'+esc(other.value):''} <small>${esc(last.unit)}</small></div><p class="mut">${fd(last.observation_date)} · ${summary.count} ${d?'paired readings':'readings'}</p>${change?`<p class="ha-change">Change: ${esc(summary.change)}${d?' / '+esc(otherSummary.change):''} ${esc(last.unit==='%'?'percentage points':last.unit)}</p>`:''}</article>`;
      }).join('');
      const charts=displays.map(g=>`<article class="box ha-chart"><h3>${paired.has(g)?'Blood pressure':esc(g[0].metric_name)} trend</h3><p class="mut">${esc(g[0].unit)} · Recorded readings</p>${analyticsPlot(g,paired.get(g))}</article>`).join('');
      const sorted=[...selected].sort((a,b)=>b.observation_date.localeCompare(a.observation_date)||a.metric_name.localeCompare(b.metric_name)||String(a.id).localeCompare(String(b.id)));
      const pages=Math.max(1,Math.ceil(sorted.length/pageSize));page=Math.min(page,pages-1);
      const table=sorted.slice(page*pageSize,(page+1)*pageSize).map(r=>`<tr><td>${fd(r.observation_date)}</td><td>${esc(r.metric_name)}</td><td>${esc(r.value)} ${esc(r.unit)}</td><td><span class="ha-review">${esc(({ai_extracted:'Unverified',verified:'Verified'})[r.review_status]||'Review pending')}</span></td><td><details><summary>Report · Page ${esc(r.source_page)}</summary><p class="ha-source-name">${esc(p.files.find(f=>String(f.id)===String(r.document_id))?.name||'Source report')}</p><p class="ha-evidence">${esc(r.source_text)}</p><button class="btn" data-act="cite" data-id="${esc(r.document_id)}">Open report</button></details></td></tr>`).join('');
      resultHost.innerHTML=selected.length?`<p class="ha-count mut">${selected.length} measurements · ${new Set(selected.map(r=>r.document_id)).size} source reports</p><div class="ha-grid">${cards}</div><div class="ha-charts">${charts}</div><div class="box ha-history"><h3>Measurement history</h3><p class="mut ha-history-caption">Newest first · 5 readings per page</p><div class="ha-table"><table><thead><tr><th>Date</th><th>Measurement</th><th>Value</th><th>Review</th><th>Evidence</th></tr></thead><tbody>${table}</tbody></table></div><div class="ha-pagination"><span class="mut">${page*pageSize+1}–${Math.min((page+1)*pageSize,sorted.length)} of ${sorted.length}</span><button class="btn" id="haPrev" ${page===0?'disabled':''}>Previous</button><button class="btn" id="haNext" ${page===pages-1?'disabled':''}>Next</button></div></div>`:'<div class="box"><h3>No measurements available</h3><p class="mut">No extracted observations match these filters. Reports must be extracted before analytics appear.</p></div>';
      if(selected.length) mountPatientCharts(resultHost,displays,paired,p);
      if(selected.length){$('#haPrev',host).onclick=()=>{page--;render();};$('#haNext',host).onclick=()=>{page++;render();};}

      } catch(error) { if(active()&&generation===filterGeneration){resultHost.innerHTML='<div class="box"><h3>Unable to load filtered analytics</h3><p class="mut">Try a narrower date range or refresh.</p></div>';}}
    };
    $('#haPeriod',host).addEventListener('change',()=>{page=0;render();}); category.addEventListener('change',()=>{page=0;render();});
    for(const control of [metric,from,to])control.addEventListener('change',()=>{page=0;render();});
    $('#haRefresh',host).addEventListener('click',()=>loadAnalytics(p)); render();
  } catch (error) { if (active()) { host.innerHTML = '<div class="box"><h3>Unable to load analytics</h3><p class="mut">Please retry or sign in again.</p><button class="btn" id="haRetry">Retry</button></div>'; $('#haRetry',host).onclick=()=>loadAnalytics(p); } }
}
function analyticsPlot(rows, secondary) {
  const all=[...rows,...(secondary||[])], values=all.map(r=>r.value), lo=Math.min(...values), hi=Math.max(...values), pad=(hi-lo)*.12||Math.max(Math.abs(lo)*.05,.1), rawMin=lo-pad,rawMax=hi+pad;
  const target=(rawMax-rawMin)/4, power=10**Math.floor(Math.log10(target));
  const step=([1,2,2.5,5,10].find(n=>n*power>=target)||10)*power;
  const min=Math.floor(rawMin/step)*step,max=Math.ceil(rawMax/step)*step;
  const tickCount=Math.round((max-min)/step);
  const formatDate=date=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC',...(start!==end&&new Date(start).getUTCFullYear()!==new Date(end).getUTCFullYear()?{year:'2-digit'}:{})}).format(new Date(date));
  const times=all.map(r=>Date.parse(r.observation_date)), start=Math.min(...times), end=Math.max(...times);
  const x=r=>start===end?240:58+(Date.parse(r.observation_date)-start)/(end-start)*380, y=v=>170-(v-min)/(max-min)*145;
  const ticks=Array.from({length:tickCount+1},(_,i)=>min+step*i).map(v=>`<line x1="58" x2="438" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-dasharray="4 4"/><text x="49" y="${y(v)+4}" text-anchor="end">${esc(Number(v.toPrecision(12)))}</text>`).join('');
  const draw=(g,color)=>{
    const sorted=[...g].sort((a,b)=>a.observation_date.localeCompare(b.observation_date));
    const unique=new Set(sorted.map(r=>r.observation_date)).size===sorted.length;
    const sparse=sorted[0]?.metric_code==='hba1c';
    const points=sorted.map(r=>`${x(r)},${y(r.value)}`).join(' ');
    const connect=unique&&sorted.length>1;
    const area=connect&&!sparse&&!secondary?`<polygon points="${x(sorted[0])},170 ${points} ${x(sorted[sorted.length-1])},170" fill="${color}" opacity=".09"/>`:'';
    const line=connect?`<polyline points="${points}" stroke="${color}" stroke-width="2.5" fill="none" stroke-linejoin="round" ${sparse?'stroke-dasharray="5 5"':''}/>`:'';
    const labels=unique&&sorted.length<=8;
    return area+line+sorted.map((r,i)=>`<circle cx="${x(r)}" cy="${y(r.value)}" r="4.5" fill="${color}" tabindex="0" aria-label="${esc(r.observation_date)}: ${esc(r.value)} ${esc(r.unit)}"><title>${esc(r.observation_date)}: ${esc(r.value)} ${esc(r.unit)}</title></circle>${labels?`<text class="ha-point-value" x="${x(r)}" y="${y(r.value)+(color==='var(--bluink)'?15:-10)}" text-anchor="middle" style="fill:${color}">${esc(r.value)}</text>`:''}`).join('');
  };
  const dates=[...new Set(all.map(r=>r.observation_date))].sort();
  const labels=dates.filter((_,i)=>i===0||i===dates.length-1|| (dates.length<=6)).map(date=>`<text x="${x({observation_date:date})}" y="194" text-anchor="middle">${esc(formatDate(date))}</text>`).join('');
  return `<svg class="ha-plot" viewBox="0 0 480 210" role="img" aria-label="Recorded ${esc(rows[0].metric_name)} measurements">${ticks}${draw(rows,'var(--p)')}${secondary?draw(secondary,'var(--bluink)'):''}${labels}</svg>${secondary?'<div class="ha-legend"><span>● Systolic</span><span>● Diastolic</span></div>':''}<small class="mut">Recorded readings only · No estimated values${rows[0].metric_code==='hba1c'?' · Dashed line connects recorded readings only':''}</small>`;
}

/* Interactive enhancement; retain the accessible SVG if ECharts is unavailable. */
function mountPatientCharts(host,groups,paired,p){
  if(!window.echarts)return;
  host.querySelectorAll('.ha-chart').forEach((card,i)=>{
    const g=groups[i], secondary=paired.get(g), fallback=card.querySelector('.ha-plot');
    const el=document.createElement('div');el.className='ha-interactive';el.setAttribute('role','img');el.setAttribute('aria-label',`${g[0].metric_name} recorded trend; exact readings in measurement history`);fallback.before(el);
    let chart, resize, observer;
    const cleanup=()=>{resize?.disconnect();observer?.disconnect();chart?.dispose();};
    try{
      chart=echarts.init(el);
      const series=[g,...(secondary?[secondary]:[])].map((rows,j)=>({name:secondary?(j?'Diastolic':'Systolic'):rows[0].metric_name,type:new Set(rows.map(r=>r.observation_date)).size===rows.length?'line':'scatter',symbolSize:7,showSymbol:true,smooth:false,connectNulls:false,lineStyle:{type:rows[0].metric_code==='hba1c'?'dashed':'solid'},data:rows.map(r=>({value:[Date.parse(r.observation_date),r.value],date:r.observation_date,unit:r.unit,source:p.files.find(f=>String(f.id)===String(r.document_id))?.name||'Source report',page:r.source_page}))}));
      chart.setOption({useUTC:true,color:['#0F7B6C','#6366F1'],animation:false,grid:{left:12,right:18,top:secondary?30:12,bottom:42,containLabel:true},legend:{show:!!secondary,textStyle:{fontSize:12}},tooltip:{trigger:'item',renderMode:'richText',confine:true,formatter:item=>`${item.seriesName}\n${item.data.date}: ${item.value[1]} ${item.data.unit}\n${item.data.source} · Page ${item.data.page}`},xAxis:{type:'time',axisLabel:{hideOverlap:true,fontSize:11,formatter:'{dd} {MMM}'}},yAxis:{type:'value',scale:true,axisLabel:{fontSize:11},splitLine:{lineStyle:{color:'#E2E8F0',type:'dashed'}}},dataZoom:[{type:'slider',height:16,bottom:8,filterMode:'none',showDetail:false}],series});
      fallback.hidden=true;fallback.style.display='none';const legend=card.querySelector('.ha-legend');if(legend)legend.style.display='none';
      resize=new ResizeObserver(()=>chart.resize());resize.observe(el);
      observer=new MutationObserver(()=>{if(!el.isConnected)cleanup();});observer.observe(document.body,{childList:true,subtree:true});
    }catch(e){cleanup();el.remove();fallback.hidden=false;fallback.style.display='';const legend=card.querySelector('.ha-legend');if(legend)legend.style.display='';}
  });
}
