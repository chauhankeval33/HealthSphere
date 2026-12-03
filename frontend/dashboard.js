const hsIcons = {"dashboard": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/></svg>", "patients": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21v-2a8 8 0 0 1 16 0v2\"/></svg>", "file": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6\"/></svg>", "activity": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2 12h5l3-8 4 16 3-8h5\"/></svg>", "review": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"5\" y=\"4\" width=\"14\" height=\"17\" rx=\"2\"/><path d=\"M9 4V2h6v2 M9 13l2 2 4-5\"/></svg>", "panel": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M9 4v16\"/></svg>", "logout": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M10 4H4v16h6 M10 12h11 M17 8l4 4-4 4\"/></svg>"};
/* Authenticated dashboard; no persistent dashboard cache. */
let hsDashboardGeneration = 0;
let hsCharts = [];
let hsResize = null;
function hsDisposeDashboard() {
  hsDashboardGeneration++;
  hsCharts.forEach(c => c.dispose()); hsCharts = [];
  if (hsResize) hsResize.disconnect(); hsResize = null;
}
function hsShell(active) {
  hsDisposeDashboard();
  document.body.classList.toggle('hs-shell', !!active);
  const nav = document.getElementById('hs-nav');
  nav.hidden = !active;
  document.body.classList.toggle('hs-collapsed', !!active && hsCollapsed);
  const header = document.getElementById('hs-header');
  header.hidden = !active;
  document.getElementById('hs-crumb').textContent = active === 'patients' ? 'Patients' : 'Dashboard';
  hsSyncToggle();
  nav.querySelectorAll('a').forEach(a => {
    if (a.dataset.page === active) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
}
let hsCollapsed = false;
function hsSyncToggle() {
  const b = document.getElementById('hs-toggle');
  b.setAttribute('aria-expanded', String(!hsCollapsed));
  b.setAttribute('aria-label', hsCollapsed ? 'Expand sidebar' : 'Collapse sidebar');
}
document.getElementById('hs-toggle').addEventListener('click', () => {
  hsCollapsed = !hsCollapsed;
  document.body.classList.toggle('hs-collapsed', hsCollapsed);
  hsSyncToggle();
  requestAnimationFrame(() => hsCharts.forEach(c => c.resize()));
});
function hsChart(id, option) {
  const el = document.getElementById(id);
  if (!window.echarts || !el) return;
  const chart = echarts.init(el, null, {renderer:'svg'});
  chart.setOption(option); hsCharts.push(chart);
  if (typeof ResizeObserver === 'undefined') return;
  if (!hsResize) hsResize = new ResizeObserver(() => hsCharts.forEach(c=>c.resize()));
  hsResize.observe(el);
}
const hsStatusNames = {completed:'Completed',not_started:'Not started',pending:'Pending',processing:'Processing',failed:'Failed',identity_conflict:'Identity conflict',review_required:'Review required'};
const hsStatusColors = {completed:'#0F7B6C',not_started:'#CBD5E1',pending:'#D97706',processing:'#6366F1',failed:'#DC2626',identity_conflict:'#B45309',review_required:'#EAB308'};
function hsCounts(obj) { return Object.entries(obj).map(([key,value])=>`<div class="hs-count"><span>${esc(hsStatusNames[key]||key)}</span><b>${esc(value)}</b></div>`).join('') || '<p class="mut">No reports yet.</p>'; }
async function hsDashboard(months=6) {
  hsDisposeDashboard(); const generation=hsDashboardGeneration, token=authToken;
  const root=document.getElementById('app');
  root.innerHTML=`<section class="hs-dash"><div class="hs-dash-head"><div><h1>Healthcare overview</h1><p class="mut">Monitor patient records and document activity.</p></div><label>Monthly activity period<select id="hs-months">${[1,6,12,24].map(n=>`<option value="${n}" ${n===months?'selected':''}>Last ${n} month${n===1?'':'s'}</option>`).join('')}</select></label></div><div id="hs-dash-body" aria-live="polite"><p class="hs-panel">Loading dashboard…</p></div></section>`;
  document.getElementById('hs-months').onchange=e=>hsDashboard(Number(e.target.value));
  const valid=()=>generation===hsDashboardGeneration && token===authToken && !!token;
  try {
    const d=await apiRequest(`/api/dashboard/overview?months=${months}`);
    if(!valid()) return;
    const k=d.kpis, total=k.total_documents, pct=total?(k.completed_extractions/total*100).toFixed(1):0;
    const metrics=d.measurement_types;
    const indexing = d.indexing_statuses;
    const indexed = indexing.completed || 0;
    const ipct = total ? (indexed/total*100).toFixed(1) : '0.0';
    const events = d.recent_activity;
    const eventRows = events.map((a,i)=>`<a class="hs-event" ${i>=5?'hidden':''} href="#/patient/${encodeURIComponent(a.patient_id)}"><span class="hs-event-icon">${hsIcons[a.event_type==='document_uploaded'?'file':'review']}</span><span class="hs-event-text"><b>${esc(a.title)}</b><small>${esc(a.patient_name)} · ${a.event_type==='document_uploaded'?'Report uploaded':'Visit note created'}</small></span><time datetime="${esc(a.event_at)}" title="${esc(new Date(a.event_at).toLocaleString())}">${esc(new Date(a.event_at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}))}</time><span aria-hidden="true">›</span></a>`).join('');
    document.getElementById('hs-dash-body').innerHTML=`
      <div class="hs-scope">All-time workspace totals</div>
      <div class="hs-kpis">${[['Patients',k.total_patients,'Registered records','patients'],['Reports',total,'All uploaded documents','file'],['Measurements',k.total_observations,`${k.unverified_observations} unverified`,'activity'],['Reports requiring review',k.reports_requiring_review,'Extraction review or identity conflict','review']].map(([label,value,sub,icon])=>`<article class="hs-panel hs-kpi"><div class="hs-kpi-label"><span>${label}</span><i>${hsIcons[icon]}</i></div><strong>${esc(value)}</strong><small>${esc(sub)}</small></article>`).join('')}</div>
      <div class="hs-dash-grid">
      <article class="hs-panel"><h2>Monthly activity</h2><p class="mut">UTC calendar months · current month to date</p><div id="hs-month-chart" class="hs-chart" ${window.echarts?'':'hidden'}></div><details ${window.echarts?'':'open'}><summary>Activity data</summary>${d.monthly_activity.map(m=>`<div class="hs-count"><span>${esc(m.month)}</span><span>${esc(m.reports)} reports · ${esc(m.patients)} patients · ${esc(m.visits)} visits</span></div>`).join('')}</details></article>
      <article class="hs-panel"><h2>Extraction status</h2><p class="mut">All uploaded documents</p>${total&&window.echarts?`<div class="hs-donut-wrap"><div id="hs-extract-chart" class="hs-chart"></div><div class="hs-donut-center"><strong>${pct}%</strong><small>Completed</small></div></div>`:`<p class="mut">${total?pct+'% completed':'No reports yet'}</p>`}${hsCounts(d.extraction_statuses)}</article>
      <article class="hs-panel"><h2>Measurement types</h2><p class="mut">All-time counts, not clinical values</p>${metrics.length?`<div id="hs-metric-chart" class="hs-chart" ${window.echarts?'':'hidden'} style="height:${Math.max(180,metrics.length*27+40)}px"></div><details ${window.echarts?'':'open'}><summary>View measurement data</summary>${metrics.map(m=>`<div class="hs-count"><span>${esc(m.metric_name)}</span><b>${esc(m.total)}</b></div>`).join('')}</details>`:'<p class="mut">No measurements yet.</p>'}</article>
      <article class="hs-panel hs-index-panel"><h2>Document indexing</h2><p class="mut">Stored processing status, not verified chat readiness.</p><strong class="hs-big">${total?ipct+'%':'—'}</strong><p class="mut">${indexed} of ${total} documents completed</p>${total?`<div class="hs-progress" aria-hidden="true">${Object.entries(indexing).map(([key,value])=>`<span style="width:${value/total*100}%;background:${hsStatusColors[key]||'#64748B'}"></span>`).join('')}</div>`:''}${hsCounts(indexing)}<div class="hs-visit-row"><span>${hsIcons.review} Visit notes</span><b>${esc(k.total_visit_notes)}</b></div></article>
      <article class="hs-panel hs-wide"><h2>Recent activity</h2>${eventRows||'<p class="mut">No recent activity.</p>'}${events.length>5?`<button class="hs-show-events" id="hs-show-events" aria-expanded="false">Show all ${events.length} recent records</button>`:''}</article></div><p class="hs-notice">Demo workspace · Extracted measurements require verification against original reports. Not for clinical decisions.</p>`;
    const more=document.getElementById('hs-show-events');
    if(more) more.onclick=()=>{const expanded=more.getAttribute('aria-expanded')==='true'; document.querySelectorAll('.hs-event').forEach((el,i)=>el.hidden=expanded&&i>=5); more.setAttribute('aria-expanded',String(!expanded)); more.textContent=expanded?`Show all ${events.length} recent records`:'Show fewer records';};
    const tip={trigger:'axis',renderMode:'richText'};
    hsChart('hs-month-chart',{color:['#0F7B6C','#6366F1','#D97706'],tooltip:tip,legend:{bottom:0},grid:{left:45,right:15,top:15,bottom:65},xAxis:{type:'category',data:d.monthly_activity.map(m=>new Date(m.month+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:'short',year:'2-digit',timeZone:'UTC'})),axisLabel:{rotate:months>6?45:0}},yAxis:{type:'value',minInterval:1},series:[['Reports','reports'],['Patients','patients'],['Visits','visits']].map(([name,key])=>({name,type:'bar',itemStyle:{borderRadius:[4,4,0,0]},data:d.monthly_activity.map(m=>m[key])}))});
    if(total) hsChart('hs-extract-chart',{tooltip:{trigger:'item',renderMode:'richText'},series:[{type:'pie',radius:['65%','86%'],label:{show:false},data:Object.entries(d.extraction_statuses).map(([key,value])=>({name:hsStatusNames[key]||key,value,itemStyle:{color:hsStatusColors[key]||'#64748B'}}))}]});
    if(metrics.length) hsChart('hs-metric-chart',{color:['#0F7B6C'],tooltip:tip,grid:{left:120,right:25,top:10,bottom:30},xAxis:{type:'value',minInterval:1},yAxis:{type:'category',inverse:true,data:metrics.map(m=>m.metric_name),axisLabel:{width:110,overflow:'truncate'}},series:[{type:'bar',barMaxWidth:20,itemStyle:{borderRadius:[0,4,4,0]},data:metrics.map(m=>m.total),label:{show:true,position:'right'}}]});
  } catch(e) { if(valid()) { document.getElementById('hs-dash-body').innerHTML='<div class="hs-panel"><h2>Unable to load dashboard</h2><p class="mut">Please retry or sign in again.</p><button class="btn" id="hs-retry">Retry</button></div>'; document.getElementById('hs-retry').onclick=()=>hsDashboard(months); } }
}
