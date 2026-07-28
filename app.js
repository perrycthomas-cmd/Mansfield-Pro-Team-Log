const STORAGE_KEY = 'perryTrainingWebsiteV1';
const todayISO = () => new Date().toISOString().slice(0,10);
const uid = () => Math.random().toString(36).slice(2)+Date.now().toString(36);
const fmt = n => Number(n||0).toFixed(1);
const esc = s => String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const startOfWeek = value => { const d=new Date(value+'T12:00:00'); const day=(d.getDay()+6)%7; d.setDate(d.getDate()-day); return d; };
const addDays = (d,n) => { const x=new Date(d); x.setDate(x.getDate()+n); return x; };
const iso = d => d.toISOString().slice(0,10);
const niceDate = d => new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'}).format(d);
const dayName = d => new Intl.DateTimeFormat('en-US',{weekday:'short'}).format(d);

let seed = null;
let state = null;
let role = 'athlete';
let page = 'dashboard';
let athleteId = 'athlete-1';

const els = {
  app: document.querySelector('#app'), nav: document.querySelector('#nav'), title: document.querySelector('#pageTitle'),
  eyebrow: document.querySelector('#eyebrow'), date: document.querySelector('#workingDate'), athlete: document.querySelector('#athleteSelect'),
  sidebar: document.querySelector('#sidebar'), sessionDialog: document.querySelector('#sessionDialog'), logDialog: document.querySelector('#logDialog')
};

async function init(){
  seed = await fetch('data/seed_data.json').then(r=>r.json());
  state = loadState() || makeInitialState();
  els.date.value = todayISO();
  hydrateSelectors();
  bindGlobal();
  render();
}

function makeInitialState(){
  return {
    athletes:[{id:'athlete-1',name:'Perry Thomas',email:'',active:true}],
    planned:seed.planned_sessions.map((x,i)=>({id:'plan-'+i,athleteId:'athlete-1',...x,training_load:0,l3_hours:0,l4_hours:0,coach_notes:''})),
    completed:[], recovery:[], masterWeeks:seed.master_weeks
  };
}
function save(){ localStorage.setItem(STORAGE_KEY,JSON.stringify(state)); }
function loadState(){ try{return JSON.parse(localStorage.getItem(STORAGE_KEY));}catch{return null;} }
function activeAthlete(){ return state.athletes.find(a=>a.id===athleteId)||state.athletes[0]; }
function workingWeek(){ return startOfWeek(els.date.value); }

function hydrateSelectors(){
  els.athlete.innerHTML = state.athletes.filter(a=>a.active).map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('');
  athleteId = state.athletes.some(a=>a.id===athleteId)?athleteId:state.athletes[0].id;
  els.athlete.value=athleteId;
  const modes=[...new Set(seed.modes.flatMap(m=>[m.abbr,m.name]).filter(Boolean))].sort();
  document.querySelector('#sessionMode').innerHTML=modes.map(x=>`<option>${esc(x)}</option>`).join('');
  document.querySelector('#sessionIntensity').innerHTML='<option value="">None</option>'+seed.intensities.map(x=>`<option>${esc(x.abbr)}</option>`).join('');
}

function bindGlobal(){
  document.querySelectorAll('.role').forEach(b=>b.onclick=()=>{role=b.dataset.role;document.querySelectorAll('.role').forEach(x=>x.classList.toggle('active',x===b));page=role==='coach'?'planner':'dashboard';render();});
  els.athlete.onchange=e=>{athleteId=e.target.value;render();};
  els.date.onchange=render;
  document.querySelector('#prevWeek').onclick=()=>{els.date.value=iso(addDays(new Date(els.date.value+'T12:00:00'),-7));render();};
  document.querySelector('#nextWeek').onclick=()=>{els.date.value=iso(addDays(new Date(els.date.value+'T12:00:00'),7));render();};
  document.querySelector('#menuBtn').onclick=()=>els.sidebar.classList.toggle('open');
  document.querySelector('#exportBtn').onclick=exportData;
  document.querySelector('#resetBtn').onclick=()=>{if(confirm('Reset all browser data to the original workbook seed?')){localStorage.removeItem(STORAGE_KEY);state=makeInitialState();hydrateSelectors();render();}};
  document.querySelector('#sessionForm').addEventListener('submit',savePlannedSession);
  document.querySelector('#logForm').addEventListener('submit',saveCompletedSession);
}

function navItems(){
  return role==='coach' ? [['planner','Coach Planner'],['dashboard','Dashboard'],['annual','Annual Plan'],['analytics','Analytics'],['athletes','Athletes']] : [['dashboard','Dashboard'],['week','Weekly Plan'],['log','Training History'],['recovery','Recovery'],['annual','Annual Plan'],['analytics','Analytics']];
}
function renderNav(){ els.nav.innerHTML=navItems().map(([id,label])=>`<button class="nav-button ${page===id?'active':''}" data-page="${id}">${label}</button>`).join(''); els.nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{page=b.dataset.page;els.sidebar.classList.remove('open');render();}); }
function render(){
  renderNav();
  const titles={dashboard:['TRAINING OVERVIEW','Dashboard'],planner:['COACH VIEW','Weekly Planner'],week:['ATHLETE VIEW','Weekly Plan'],log:['ATHLETE VIEW','Training History'],recovery:['READINESS','Recovery'],annual:['YEAR AT A GLANCE','Annual Plan'],analytics:['TRAINING TRENDS','Analytics'],athletes:['TEAM MANAGEMENT','Athletes']};
  [els.eyebrow.textContent,els.title.textContent]=titles[page]||titles.dashboard;
  ({dashboard:renderDashboard,planner:renderPlanner,week:renderWeek,log:renderHistory,recovery:renderRecovery,annual:renderAnnual,analytics:renderAnalytics,athletes:renderAthletes}[page]||renderDashboard)();
}

function sessionsForWeek(){ const ws=workingWeek(),we=addDays(ws,6); return state.planned.filter(x=>x.athleteId===athleteId&&x.date>=iso(ws)&&x.date<=iso(we)).sort((a,b)=>(a.date+a.slot).localeCompare(b.date+b.slot)); }
function completedForWeek(){ const ws=workingWeek(),we=addDays(ws,6); return state.completed.filter(x=>x.athleteId===athleteId&&x.date>=iso(ws)&&x.date<=iso(we)); }
function metricsMarkup(plans,done){
  const pHours=plans.reduce((s,x)=>s+Number(x.planned_hours||0),0), dHours=done.reduce((s,x)=>s+Number(x.duration_hours||0),0), load=plans.reduce((s,x)=>s+Number(x.training_load||0),0), completion=pHours?Math.min(100,dHours/pHours*100):0;
  return `<div class="metrics"><div class="metric"><span>Planned hours</span><strong>${fmt(pHours)}</strong></div><div class="metric"><span>Completed hours</span><strong>${fmt(dHours)}</strong></div><div class="metric"><span>Planned load</span><strong>${Math.round(load)}</strong></div><div class="metric"><span>Completion</span><strong>${Math.round(completion)}%</strong></div></div>`;
}
function renderDashboard(){
  const athlete=activeAthlete(),plans=sessionsForWeek(),done=completedForWeek(),ws=workingWeek();
  const next=plans.find(p=>!state.completed.some(c=>c.planId===p.id));
  els.app.innerHTML=`<section class="hero"><div><p class="eyebrow">WEEK OF ${niceDate(ws).toUpperCase()}</p><h2>${role==='coach'?'Coach dashboard':`Welcome back, ${esc(athlete.name.split(' ')[0])}`}</h2><p>${next?`Next: ${esc(next.description)} · ${next.planned_hours} h`:'No upcoming workout is currently scheduled.'}</p></div>${role==='coach'?'<button class="primary" id="heroAdd">Add workout</button>':''}</section>${metricsMarkup(plans,done)}<div class="grid-2"><div class="card"><div class="card-head"><h3>This week</h3><button class="ghost" id="viewWeek">Open full week</button></div>${miniWeek(plans)}</div><div class="card"><div class="card-head"><h3>Intensity distribution</h3></div>${intensityProgress(plans)}</div></div>`;
  document.querySelector('#viewWeek').onclick=()=>{page=role==='coach'?'planner':'week';render();};
  document.querySelector('#heroAdd')?.addEventListener('click',()=>openSessionDialog());
  bindSessionClicks();
}
function miniWeek(plans){
  const ws=workingWeek(); return `<div class="week-grid">${[0,1,2,3,4,5,6].map(i=>{const d=addDays(ws,i),arr=plans.filter(x=>x.date===iso(d));return `<div class="day-column ${iso(d)===todayISO()?'today':''}"><div class="day-head"><strong>${dayName(d)}</strong><span>${niceDate(d)}</span></div>${arr.length?arr.map(sessionCard).join(''):'<div class="empty">Rest / open</div>'}</div>`}).join('')}</div>`;
}
function sessionCard(s){ const done=state.completed.some(c=>c.planId===s.id); return `<div class="session ${done?'completed':''}" data-session="${s.id}"><div class="tag">${esc(s.slot)} · ${esc(s.intensity||'EASY')}</div><h4>${esc(s.description||s.mode)}</h4><p>${fmt(s.planned_hours)} h · ${esc(s.mode)}</p></div>`; }
function intensityProgress(plans){
  const totals={}; plans.forEach(x=>totals[x.intensity||'General']=(totals[x.intensity||'General']||0)+Number(x.planned_hours||0)); const max=Math.max(1,...Object.values(totals));
  return Object.entries(totals).length?Object.entries(totals).map(([k,v])=>`<div class="progress-row"><div class="progress-label"><span>${esc(k)}</span><strong>${fmt(v)} h</strong></div><div class="progress"><span style="width:${v/max*100}%"></span></div></div>`).join(''):'<div class="empty">No sessions planned this week.</div>';
}

function renderPlanner(){
  const plans=sessionsForWeek(),done=completedForWeek(),ws=workingWeek();
  els.app.innerHTML=`<div class="planner-toolbar"><div><h2 style="margin:0">${esc(activeAthlete().name)} · ${niceDate(ws)}–${niceDate(addDays(ws,6))}</h2><p style="color:var(--muted);margin:5px 0 0">Plan workouts using the original Log/Plan columns C–I.</p></div><button class="primary" id="addWorkout">+ Add workout</button></div>${metricsMarkup(plans,done)}<div class="card"><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Mode</th><th>Intensity</th><th>Workout description</th><th>Duration</th><th>Load</th><th>L3</th><th>L4</th><th></th></tr></thead><tbody>${plans.length?plans.map(s=>`<tr><td>${esc(s.date)}<br><small>${esc(s.slot)}</small></td><td>${esc(s.mode)}</td><td>${esc(s.intensity||'—')}</td><td><strong>${esc(s.description)}</strong>${s.coach_notes?`<br><small>${esc(s.coach_notes)}</small>`:''}</td><td>${fmt(s.planned_hours)}</td><td>${Math.round(s.training_load||0)}</td><td>${Number(s.l3_hours||0).toFixed(2)}</td><td>${Number(s.l4_hours||0).toFixed(2)}</td><td><div class="actions"><button class="mini edit" data-id="${s.id}">Edit</button><button class="mini copy" data-id="${s.id}">Copy</button><button class="mini delete" data-id="${s.id}">×</button></div></td></tr>`).join(''):'<tr><td colspan="9" class="empty">No workouts planned this week.</td></tr>'}</tbody></table></div></div>`;
  document.querySelector('#addWorkout').onclick=()=>openSessionDialog();
  document.querySelectorAll('.edit').forEach(b=>b.onclick=()=>openSessionDialog(state.planned.find(x=>x.id===b.dataset.id)));
  document.querySelectorAll('.copy').forEach(b=>b.onclick=()=>{const s=state.planned.find(x=>x.id===b.dataset.id);state.planned.push({...s,id:uid(),date:iso(addDays(new Date(s.date+'T12:00:00'),7))});save();render();});
  document.querySelectorAll('.delete').forEach(b=>b.onclick=()=>{if(confirm('Delete this planned workout?')){state.planned=state.planned.filter(x=>x.id!==b.dataset.id);save();render();}});
}
function openSessionDialog(s=null){
  document.querySelector('#dialogTitle').textContent=s?'Edit workout':'Add workout';
  document.querySelector('#sessionId').value=s?.id||''; document.querySelector('#sessionDate').value=s?.date||els.date.value;
  document.querySelector('#sessionSlot').value=s?.slot||'AM'; document.querySelector('#sessionMode').value=s?.mode||document.querySelector('#sessionMode').options[0]?.value;
  document.querySelector('#sessionIntensity').value=s?.intensity||''; document.querySelector('#sessionDescription').value=s?.description||'';
  document.querySelector('#sessionHours').value=s?.planned_hours??1.5; document.querySelector('#sessionLoad').value=s?.training_load??0;
  document.querySelector('#sessionL3').value=s?.l3_hours??0; document.querySelector('#sessionL4').value=s?.l4_hours??0; document.querySelector('#sessionNotes').value=s?.coach_notes||'';
  els.sessionDialog.showModal();
}
function savePlannedSession(e){
  e.preventDefault(); if(e.submitter?.value==='cancel')return;
  const id=document.querySelector('#sessionId').value||uid(); const record={id,athleteId,date:document.querySelector('#sessionDate').value,slot:document.querySelector('#sessionSlot').value,mode:document.querySelector('#sessionMode').value,intensity:document.querySelector('#sessionIntensity').value,description:document.querySelector('#sessionDescription').value,planned_hours:Number(document.querySelector('#sessionHours').value),training_load:Number(document.querySelector('#sessionLoad').value),l3_hours:Number(document.querySelector('#sessionL3').value),l4_hours:Number(document.querySelector('#sessionL4').value),coach_notes:document.querySelector('#sessionNotes').value};
  const idx=state.planned.findIndex(x=>x.id===id); idx>=0?state.planned[idx]=record:state.planned.push(record);save();els.sessionDialog.close();render();
}

function renderWeek(){ const plans=sessionsForWeek(),done=completedForWeek(); els.app.innerHTML=`<div class="notice">Tap a workout to log it as completed. Coach changes appear in this weekly plan.</div>${metricsMarkup(plans,done)}${miniWeek(plans)}`;bindSessionClicks(); }
function bindSessionClicks(){ document.querySelectorAll('[data-session]').forEach(el=>el.onclick=()=>{const s=state.planned.find(x=>x.id===el.dataset.session); if(role==='coach')openSessionDialog(s);else openLogDialog(s);}); }
function openLogDialog(s){ const prior=state.completed.find(x=>x.planId===s.id); document.querySelector('#logPlanId').value=s.id;document.querySelector('#logDate').value=s.date;document.querySelector('#logHours').value=prior?.duration_hours??s.planned_hours;document.querySelector('#logRpe').value=prior?.rpe??5;document.querySelector('#logDescription').value=prior?.description??s.description;document.querySelector('#logFeeling').value=prior?.feeling??'Normal';document.querySelector('#logSleep').value=prior?.sleep_hours??'';document.querySelector('#logHrv').value=prior?.hrv??'';document.querySelector('#logComments').value=prior?.comments??'';els.logDialog.showModal(); }
function saveCompletedSession(e){ e.preventDefault();if(e.submitter?.value==='cancel')return;const planId=document.querySelector('#logPlanId').value;const old=state.completed.find(x=>x.planId===planId);const rec={id:old?.id||uid(),planId,athleteId,date:document.querySelector('#logDate').value,duration_hours:Number(document.querySelector('#logHours').value),rpe:Number(document.querySelector('#logRpe').value),description:document.querySelector('#logDescription').value,feeling:document.querySelector('#logFeeling').value,sleep_hours:Number(document.querySelector('#logSleep').value||0),hrv:Number(document.querySelector('#logHrv').value||0),comments:document.querySelector('#logComments').value};const idx=state.completed.findIndex(x=>x.planId===planId);idx>=0?state.completed[idx]=rec:state.completed.push(rec);save();els.logDialog.close();render(); }

function renderHistory(){ const rows=state.completed.filter(x=>x.athleteId===athleteId).sort((a,b)=>b.date.localeCompare(a.date)); els.app.innerHTML=`<div class="card"><div class="card-head"><h3>Completed training</h3><span>${rows.length} entries</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Workout</th><th>Hours</th><th>RPE</th><th>Feeling</th><th>Comments</th></tr></thead><tbody>${rows.length?rows.map(r=>`<tr><td>${r.date}</td><td>${esc(r.description)}</td><td>${fmt(r.duration_hours)}</td><td>${r.rpe}</td><td>${esc(r.feeling)}</td><td>${esc(r.comments)}</td></tr>`).join(''):'<tr><td colspan="6" class="empty">No completed workouts yet.</td></tr>'}</tbody></table></div></div>`; }
function renderRecovery(){ const rows=state.completed.filter(x=>x.athleteId===athleteId&&(x.sleep_hours||x.hrv)).sort((a,b)=>b.date.localeCompare(a.date)); const avg=(key)=>rows.length?rows.reduce((s,x)=>s+Number(x[key]||0),0)/rows.filter(x=>x[key]).length||0:0; els.app.innerHTML=`<div class="metrics"><div class="metric"><span>Average sleep</span><strong>${fmt(avg('sleep_hours'))} h</strong></div><div class="metric"><span>Average HRV</span><strong>${Math.round(avg('hrv'))}</strong></div><div class="metric"><span>Latest feeling</span><strong>${esc(rows[0]?.feeling||'—')}</strong></div><div class="metric"><span>Entries</span><strong>${rows.length}</strong></div></div><div class="card"><div class="card-head"><h3>Recovery history</h3></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Sleep</th><th>HRV</th><th>Feeling</th><th>Comments</th></tr></thead><tbody>${rows.length?rows.map(r=>`<tr><td>${r.date}</td><td>${fmt(r.sleep_hours)} h</td><td>${r.hrv||'—'}</td><td>${esc(r.feeling)}</td><td>${esc(r.comments)}</td></tr>`).join(''):'<tr><td colspan="5" class="empty">Recovery data is recorded when workouts are completed.</td></tr>'}</tbody></table></div></div>`; }
function renderAnnual(){ els.app.innerHTML=`<div class="card"><div class="card-head"><h3>52-week master plan</h3><span>Imported from Master Plan 25/26</span></div><div class="master-grid">${state.masterWeeks.map((w,i)=>`<div class="master-week"><span>Week ${w.week||i+1}</span><strong>${esc(w.period||w.phase||w.name||'Training week')}</strong><span>${fmt(w.total_hours||w.hours||0)} planned hours</span></div>`).join('')}</div></div>`; }
function renderAnalytics(){
  const completed=state.completed.filter(x=>x.athleteId===athleteId); const weeks={}; completed.forEach(x=>{const k=iso(startOfWeek(x.date));weeks[k]=(weeks[k]||0)+Number(x.duration_hours||0)}); const entries=Object.entries(weeks).sort().slice(-12),max=Math.max(1,...entries.map(x=>x[1])); const plans=state.planned.filter(x=>x.athleteId===athleteId); const totalPlan=plans.reduce((s,x)=>s+Number(x.planned_hours||0),0), totalDone=completed.reduce((s,x)=>s+Number(x.duration_hours||0),0),avgRpe=completed.length?completed.reduce((s,x)=>s+Number(x.rpe||0),0)/completed.length:0;
  els.app.innerHTML=`<div class="metrics"><div class="metric"><span>All planned hours</span><strong>${fmt(totalPlan)}</strong></div><div class="metric"><span>All completed hours</span><strong>${fmt(totalDone)}</strong></div><div class="metric"><span>Average RPE</span><strong>${fmt(avgRpe)}</strong></div><div class="metric"><span>Logged sessions</span><strong>${completed.length}</strong></div></div><div class="grid-2"><div class="card"><div class="card-head"><h3>Completed hours by week</h3></div><div class="chart">${entries.length?entries.map(([k,v])=>`<div class="bar" data-label="${niceDate(new Date(k+'T12:00:00'))}: ${fmt(v)} h" style="height:${Math.max(6,v/max*100)}%"></div>`).join(''):'<div class="empty">Complete workouts to build the chart.</div>'}</div></div><div class="card"><div class="card-head"><h3>Planned intensity</h3></div>${intensityProgress(plans)}</div></div>`;
}
function renderAthletes(){ els.app.innerHTML=`<div class="grid-2"><div class="card"><div class="card-head"><h3>Active athletes</h3></div>${state.athletes.map(a=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)"><div><strong>${esc(a.name)}</strong><br><small>${esc(a.email||'No email')}</small></div>${state.athletes.length>1?`<button class="mini remove-athlete" data-id="${a.id}">Remove</button>`:''}</div>`).join('')}</div><div class="card"><div class="card-head"><h3>Add athlete</h3></div><form id="athleteForm"><label>Name<input id="athleteName" required></label><label>Email<input id="athleteEmail" type="email"></label><button class="primary">Add athlete</button></form></div></div>`;document.querySelector('#athleteForm').onsubmit=e=>{e.preventDefault();const a={id:uid(),name:document.querySelector('#athleteName').value,email:document.querySelector('#athleteEmail').value,active:true};state.athletes.push(a);save();hydrateSelectors();athleteId=a.id;els.athlete.value=a.id;render();};document.querySelectorAll('.remove-athlete').forEach(b=>b.onclick=()=>{if(confirm('Remove this athlete and their data?')){state.athletes=state.athletes.filter(a=>a.id!==b.dataset.id);state.planned=state.planned.filter(x=>x.athleteId!==b.dataset.id);state.completed=state.completed.filter(x=>x.athleteId!==b.dataset.id);athleteId=state.athletes[0].id;save();hydrateSelectors();render();}}); }
function exportData(){ const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`perry-training-log-${todayISO()}.json`;a.click();URL.revokeObjectURL(a.href); }

init().catch(err=>{els.app.innerHTML=`<div class="notice">The site could not load its seed data. Run it through a local web server or deploy the folder. ${esc(err.message)}</div>`;console.error(err);});
