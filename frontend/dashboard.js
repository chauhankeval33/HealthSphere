function hsShell(active) {
  document.body.classList.toggle('hs-shell', !!active);
  const nav = document.getElementById('hs-nav');
  nav.hidden = !active;
  document.body.classList.toggle('hs-collapsed', !!active && hsCollapsed);
  const header = document.getElementById('hs-header');
  header.hidden = !active;
  const crumb = document.getElementById('hs-crumb');
  crumb.textContent = active === 'patients' ? 'Patients' : 'Dashboard';
  crumb.href = active === 'patients' ? '#/patients' : '#/dashboard';
  hsSyncToggle();
  nav.querySelectorAll('a').forEach(a => {
    if (a.dataset.page === active) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
}
const compactNav = matchMedia('(max-width: 850px)');
let hsCollapsed = compactNav.matches;
compactNav.addEventListener('change', () => setNavCollapsed(compactNav.matches));
function hsSyncToggle() {
  const b = document.getElementById('hs-toggle');
  b.setAttribute('aria-expanded', String(!hsCollapsed));
  b.setAttribute('aria-label', hsCollapsed ? 'Expand sidebar' : 'Collapse sidebar');
}
function setNavCollapsed(collapsed) {
  hsCollapsed = collapsed;
  document.body.classList.toggle('hs-collapsed', collapsed && document.body.classList.contains('hs-shell'));
  hsSyncToggle();
}
document.getElementById('hs-toggle').addEventListener('click', () => setNavCollapsed(!hsCollapsed));
document.querySelector('#hs-nav nav').addEventListener('click', event => {
  if (compactNav.matches && event.target.closest('a')) setNavCollapsed(true);
});
const hsStatusNames = {
  completed: 'Completed', not_started: 'Not started', pending: 'Pending',
  processing: 'Processing', failed: 'Failed', identity_conflict: 'Identity conflict',
  review_required: 'Review required'
};

function hsCounts(counts) {
  return Object.entries(counts).map(([key, value]) =>
    `<div class="hs-count"><span>${esc(hsStatusNames[key] || key)}</span><b>${esc(value)}</b></div>`
  ).join('') || '<p class="mut">No reports yet.</p>';
}

function hsPatientRows(events) {
  const seen = new Set();
  return events.filter(event => {
    if (seen.has(event.patient_id)) return false;
    seen.add(event.patient_id);
    return true;
  }).map(event => {
    const report = event.event_type === 'document_uploaded';
    const date = new Date(event.event_at);
    return `<a class="hs-patient-row" href="#/patient/${encodeURIComponent(event.patient_id)}">
      <span class="hs-initials" aria-hidden="true">${esc(ini(event.patient_name))}</span>
      <span class="hs-row-name"><b>${esc(event.patient_name)}</b>
        <small>${report ? 'Report' : 'Visit note'}: ${esc(event.title)}</small></span>
      <time datetime="${esc(event.event_at)}" title="${esc(date.toLocaleString())}">${esc(date.toLocaleDateString(undefined, {month:'short', day:'numeric'}))}</time>
      ${ic.arrow}
    </a>`;
  }).join('');
}

function hsActivity(months) {
  const types = ['reports', 'patients', 'visits'];
  const peak = Math.max(1, ...months.flatMap(m => types.map(type => m[type])));
  const label = m => new Date(m.month + '-01T00:00:00Z').toLocaleDateString(undefined, {
    month: 'short', year: '2-digit', timeZone: 'UTC'
  });
  const values = m => types.map(type => `${m[type]} ${type}`).join(', ');
  return `<div class="hs-legend" aria-hidden="true"><span>Reports</span><span>Patients</span><span>Visits</span></div>
    <div class="hs-bars" aria-hidden="true">
      ${months.map((m, i) => `<div class="hs-month" title="${esc(label(m))}: ${esc(values(m))}">
        <div>${types.map(type => `<span style="height:${m[type] / peak * 100}%"></span>`).join('')}</div>
        <small>${months.length <= 6 || i % 3 === 0 ? esc(label(m).split(' ')[0]) : ''}</small>
      </div>`).join('')}
    </div>
    <details><summary>Monthly totals</summary>
      ${months.map(m => `<div class="hs-count"><span>${esc(label(m))}</span><span>${esc(values(m))}</span></div>`).join('')}
    </details>`;
}

function hsOverview(d) {
  const k = d.kpis;
  const review = k.reports_requiring_review;
  const recent = hsPatientRows(d.recent_activity);
  return `<div class="hs-overview">
    <section class="hs-recent">
      <div class="hs-section-head"><h2>Recent patients</h2><a href="#/patients">All patients</a></div>
      ${recent || '<p class="hs-empty">Patient activity will appear here after a report or visit note is added.</p>'}
    </section>
    <aside class="hs-summary">
      <section class="hs-review-summary">
        <h2>Report review</h2>
        <p><strong>${esc(review)}</strong> ${review === 1 ? 'report needs' : 'reports need'} review</p>
        <details><summary>Extraction status</summary>${hsCounts(d.extraction_statuses)}</details>
      </section>
      <section class="hs-activity">
        <div class="hs-section-head"><h2>Monthly activity</h2>
          <select id="hs-months" aria-label="Monthly activity period">
            ${[1, 6, 12, 24].map(n => `<option value="${n}" ${n === d.months ? 'selected' : ''}>Last ${n} month${n === 1 ? '' : 's'}</option>`).join('')}
          </select>
        </div>
        ${hsActivity(d.monthly_activity)}
      </section>
    </aside>
  </div>
  <details class="hs-workspace-totals"><summary>Workspace totals</summary>
    <div class="hs-totals-grid">
      <section><h2>All time</h2>
        ${hsCounts({Patients: k.total_patients, Reports: k.total_documents, 'Visit notes': k.total_visit_notes,
          Measurements: k.total_observations, 'Unverified measurements': k.unverified_observations})}
      </section>
      <section><h2>Document indexing</h2>${hsCounts(d.indexing_statuses)}</section>
      <section><h2>Measurement types</h2>
        ${d.measurement_types.map(m => `<div class="hs-count"><span>${esc(m.metric_name)}</span><b>${esc(m.total)}</b></div>`).join('') || '<p class="mut">No measurements yet.</p>'}
      </section>
    </div>
  </details>
  <details class="hs-workspace-totals"><summary>Recent activity</summary>
    ${d.recent_activity.map(event => `<a class="hs-count" href="#/patient/${encodeURIComponent(event.patient_id)}">
      <span>${esc(event.patient_name)} — ${esc(event.title)}</span><time datetime="${esc(event.event_at)}">${esc(new Date(event.event_at).toLocaleString())}</time>
    </a>`).join('') || '<p class="mut">No recent activity.</p>'}
  </details>
  <p class="hs-notice">Verify extracted measurements against the original report. This demo is for fictional data only.</p>`;
}

function hsDashboard() {
  $('#app').innerHTML = `<section class="hs-dash">
    <div class="hs-dash-head">
      <h1>Overview</h1>
      <label class="search">${ic.search}<input type="search" id="hs-search" aria-label="Search patients" placeholder="Search patients"></label>
      <button class="btn pri" data-act="new">${ic.plus} New patient</button>
    </div>
    <div id="hs-search-results" aria-live="polite" hidden></div>
    <div id="hs-dash-body"></div>
  </section>`;
  const body = $('#hs-dash-body'), search = $('#hs-search'), results = $('#hs-search-results');
  const token = authToken;
  let patients;
  search.oninput = async () => {
    const query = search.value.trim();
    body.hidden = !!query;
    results.hidden = !query;
    if (!query) return;
    if (!patients) results.textContent = 'Searching patients…';
    try {
      patients ??= fetchPatients();
      const records = await patients;
      if (!search.isConnected || token !== authToken || search.value.trim() !== query) return;
      const matches = filterPatients(records, query);
      results.innerHTML = matches.map(p => `<a class="hs-patient-row" href="#/patient/${encodeURIComponent(p.id)}">
        <span class="hs-initials" aria-hidden="true">${esc(ini(p.name))}</span>
        <span class="hs-row-name"><b>${esc(p.name)}</b><small>Record ${esc(p.id.slice(0, 8))}</small></span>${ic.arrow}
      </a>`).join('') || '<p>No matching patients.</p>';
    } catch {
      patients = null;
      if (search.isConnected && search.value.trim() === query) {
        results.innerHTML = '<p>Unable to search patients. <button class="hs-retry">Retry</button></p>';
        $('.hs-retry', results).onclick = search.oninput;
      }
    }
  };

  async function loadOverview(months = 6) {
    const restoreFocus = document.activeElement === $('#hs-months', body);
    body.innerHTML = `<div class="hs-overview hs-loading" role="status">
      <span class="hs-visually-hidden">Loading dashboard…</span>
      <div>${'<i></i>'.repeat(5)}</div><div><i></i><i></i></div>
    </div>`;
    try {
      const data = await apiRequest(`/api/dashboard/overview?months=${months}`);
      if (!body.isConnected || authToken !== token) return;
      body.innerHTML = hsOverview(data);
      const period = $('#hs-months', body);
      period.onchange = () => loadOverview(Number(period.value));
      if (restoreFocus && document.activeElement === document.body) period.focus({preventScroll:true});
    } catch {
      if (!body.isConnected || authToken !== token) return;
      body.innerHTML = '<p role="alert">Unable to load the dashboard. <button class="hs-retry">Retry</button></p>';
      $('.hs-retry', body).onclick = () => loadOverview(months);
    }
  }
  loadOverview();
}
