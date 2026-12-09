import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useAuth from '../hooks/useAuth.js';
import useUserProfile from '../hooks/useUserProfile.js';
import { saveUserProfile } from '../lib/userProfile.js';
import {
  BUILD_PRIORITIES, BUILD_STATUSES, normalizeModification, normalizeModifications, parseCost, validateBuildModifications,
} from '../lib/buildPlanner.js';
import BuildPlanner from '../components/BuildPlanner.jsx';
import VehicleExportButton from '../components/VehicleExportButton.jsx';
import { getVehicleServices } from '../lib/vehicleServices.js';
import { getActiveVehicle, payloadForActiveUpdate, vehicleLabel } from '../lib/vehicleData.js';
import GarageSidebar from '../components/GarageSidebar.jsx';
import Advisor from './Advisor.jsx';
import { digitsOnly, maintenanceError, todayLocalISO, isFutureDate } from '../lib/maintenanceRules.js';
import ModMaintenanceSection from '../components/ModMaintenanceSection.jsx';
import MaintenanceOverview from '../components/MaintenanceOverview.jsx';
import LinkedReminderEditor, { LinkedModReminders } from '../components/LinkedReminderEditor.jsx';
import { getEffectiveMaintenancePlan } from '../lib/modMaintenanceIntervals.js';
import { getVehiclePhotoUrl } from '../lib/profileImages.js';
import '../styles/mod-log.css';

const categories = ['Exhaust','Intake','Suspension','Wheels','Brakes','Tune','Interior','Custom'];
const categoryIcons = { Exhaust:'♨', Intake:'≋', Suspension:'⚙', Wheels:'◉', Brakes:'◎', Tune:'⚡', Interior:'▣', Custom:'✦' };
const brands = ['OEM','AEM','Akrapovič','APR','BBS','Bilstein','Borla','Cobb','Cusco','Eventuri','Garrett','HKS','Invidia','KW','Mishimoto','Perrin','RaceChip','STI','Tein','Tomei','Whiteline','Other'];
const defaultService = () => ({name:'',type:'Maintenance',date:'',mileage:'',notes:''});
const initialMods = vehicle => normalizeModifications(vehicle?.Modifications);
const dateStr = d => d ? new Date(`${d}T12:00:00`).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}) : 'Not recorded';
function pageDate(services) {const dates=services.map(s=>s.date).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d));return dates.length?dateStr(dates.sort().at(-1)):'Not recorded';}
function Frame({title,kicker,subtitle,selected,children,extra}){
  return <div className="app-shell"><GarageSidebar selected={selected}/><main className="garage-page">
    <header className="garage-page-header"><div><p className="eyebrow orange">{kicker}</p><h1>{title}</h1><p>{subtitle}</p></div><div className="garage-header-actions">{extra}<Link className="secondary-button" to="/dashboard">← Back to overview</Link></div></header>
    {children}</main></div>;
}
function VehicleCard({vehicle}){
  return <section className="garage-vehicle-card"><div className="garage-car-art" aria-hidden="true"><img className="garage-shared-vehicle-img" src={getVehiclePhotoUrl(vehicle)} alt="Vehicle in a garage" /></div><div><strong>{vehicle?.Nickname||vehicleLabel(vehicle)}</strong><p>{vehicleLabel(vehicle)}</p><small>{vehicle?.Mileage ? `${Number(vehicle.Mileage).toLocaleString()} miles` : 'Mileage not set'}</small></div><Link className="secondary-button" to="/vehicle">Edit vehicle</Link></section>;
}
function BrandField({brand,onChange}){
  const preset=brands.some(x=>x.toLowerCase()===String(brand||'').toLowerCase());
  const [custom,setCustom]=useState(!!brand&&!preset);
  return <div className="garage-brand-field"><select aria-label="Modification brand" value={custom?'Other':brand||''} onChange={e=>{if(e.target.value==='Other'){setCustom(true);onChange('');}else{setCustom(false);onChange(e.target.value);}}}><option value="">Brand</option>{brands.map(b=><option key={b}>{b}</option>)}</select>{(custom|| (!!brand&&!preset))&&<input aria-label="Custom brand" placeholder="Enter brand" value={brand||''} onChange={e=>onChange(e.target.value)}/>}</div>;
}

const modStatusHints = { Installed:'On the car', Planned:'Next on the list', Researching:'Still deciding' };
const statusClass = status => `status-${String(status||'other').toLowerCase().replace(/[^a-z]+/g,'-')}`;

function ModLogRow({mod,update,remove,autoFocus}){
  const id=`mod-${mod.index}`;
  return <div className="mod-log-row">
    <span className="mod-log-icon" aria-hidden="true">{categoryIcons[mod.category]||'🔧'}</span>
    <div className="mod-log-main">
      <input className="mod-log-title" aria-label="Modification name" placeholder="Modification name" autoFocus={autoFocus} value={mod.title} onChange={e=>update(mod.index,'title',e.target.value)}/>
      <div className="mod-log-fields">
        <label className="mod-log-field" htmlFor={`${id}-category`}><span>Category</span>
          <select id={`${id}-category`} aria-label="Category" value={mod.category} onChange={e=>update(mod.index,'category',e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select>
        </label>
        <div className="mod-log-field"><span>Brand</span><BrandField brand={mod.brand} onChange={b=>update(mod.index,'brand',b)}/></div>
        {mod.status==='Installed'&&<label className="mod-log-field" htmlFor={`${id}-date`}><span>Installed on</span>
          <input id={`${id}-date`} type="date" max={todayLocalISO()} value={mod.date||''} onChange={e=>update(mod.index,'date',e.target.value)}/>
        </label>}
        <label className="mod-log-field" htmlFor={`${id}-priority`}><span>Priority</span>
          <select id={`${id}-priority`} value={mod.priority ?? ''} onChange={e=>update(mod.index,'priority',e.target.value)}>
            <option value="">Unset</option>
            {BUILD_PRIORITIES.map(priority=><option key={priority}>{priority}</option>)}
          </select>
        </label>
        <label className="mod-log-field" htmlFor={`${id}-estimated`}><span>Estimated cost</span>
          <span className="mod-log-price-input"><b aria-hidden="true">$</b><input id={`${id}-estimated`} inputMode="decimal" placeholder="0" value={mod.estimatedCost ?? ''} onChange={e=>update(mod.index,'estimatedCost',e.target.value)}/></span>
        </label>
        {mod.status==='Installed'&&<label className="mod-log-field" htmlFor={`${id}-actual`}><span>Actual cost</span>
          <span className="mod-log-price-input"><b aria-hidden="true">$</b><input id={`${id}-actual`} inputMode="decimal" placeholder="0" value={mod.actualCost ?? ''} onChange={e=>update(mod.index,'actualCost',e.target.value)}/></span>
        </label>}
        <label className="mod-log-field mod-log-notes" htmlFor={`${id}-notes`}><span>Notes</span>
          <input id={`${id}-notes`} placeholder="Part number, install notes…" value={mod.notes||''} onChange={e=>update(mod.index,'notes',e.target.value)}/>
        </label>
      </div>
    </div>
    <div className="mod-log-side">
      <select aria-label="Status" className={`mod-log-status ${statusClass(mod.status)}`} value={mod.status} onChange={e=>update(mod.index,'status',e.target.value)}>
        {BUILD_STATUSES.map(s=><option key={s}>{s}</option>)}
      </select>
      <button type="button" className="mod-log-remove" onClick={()=>remove(mod.index)} aria-label={`Remove ${mod.title||'modification'}`} title="Remove">×</button>
    </div>
  </div>;
}

export function ModificationsPage(){
 const {user}=useAuth();const {profile,loading,error}=useUserProfile();
 useEffect(()=>{if(!loading&&window.location.hash==='#advisor')document.getElementById('advisor')?.scrollIntoView({behavior:'smooth',block:'start'});},[loading]);
 const vehicle=getActiveVehicle(profile);const [draft,setDraft]=useState(null);const [query,setQuery]=useState('');const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [open,setOpen]=useState(null);const [statusFilter,setStatusFilter]=useState('All');const [addedIndex,setAddedIndex]=useState(null);
const rows = draft?.id === vehicle?.id ? (draft?.rows ?? initialMods(vehicle)) : initialMods(vehicle); const history=vehicle?.BuildHistory||[];
 const unsaved=draft?.id===vehicle?.id&&Array.isArray(draft?.rows);
 const indexed=rows.map((r,i)=>({...r,index:i}));
 const statusCounts=indexed.reduce((counts,r)=>({...counts,[r.status]:(counts[r.status]||0)+1}),{});
 const filtered=indexed.filter(r=>(statusFilter==='All'||r.status===statusFilter)&&`${r.category} ${r.title} ${r.brand} ${r.notes}`.toLowerCase().includes(query.trim().toLowerCase()));
 const groups=BUILD_STATUSES.map(status=>({status,mods:filtered.filter(r=>r.status===status)})).filter(g=>g.mods.length);
 function setRows(r){setDraft({id:vehicle?.id,rows:r});setMessage('');}
 function update(i,k,v){setRows(rows.map((r,j)=>i===j?{...r,[k]:v}:r));}
 function removeRow(i){setRows(rows.filter((_,j)=>j!==i));setAddedIndex(null);}
 function addRow(){setQuery('');setAddedIndex(rows.length);setRows([...rows,normalizeModification({status:statusFilter==='All'?'Installed':statusFilter})]);}
 async function persist(patch, success) {
   const validation = validateBuildModifications(patch.Modifications);
   if (validation) { setMessage(validation); return; }
   const modifications = normalizeModifications(patch.Modifications);
   if (modifications.some(mod => isFutureDate(mod.date))) {
     setMessage('Modification installation dates cannot be in the future.');
     return;
   }
   const saved = modifications.map(mod => ({
     ...mod, estimatedCost: parseCost(mod.estimatedCost), actualCost: parseCost(mod.actualCost),
   }));
   setBusy(true);
   try {
     await saveUserProfile(user.uid, payloadForActiveUpdate(profile, { ...patch, Modifications: saved }));
     setDraft(null);
     setMessage(success);
   } catch {
     setMessage('Could not save your build log. Please try again.');
   } finally {
     setBusy(false);
   }
 }
 async function archive(){const suggested=`Version ${history.length+1}`;const label=window.prompt('Name this build snapshot:',suggested);if(!label?.trim())return;await persist({Modifications:rows,BuildHistory:[...history,{label:label.trim(),archivedAt:new Date().toISOString(),modifications:structuredClone(rows)}]},'Build version archived.');}
 async function restore(build){if(!window.confirm(`Restore “${build.label}”? Your current build will be archived first.`))return;await persist({Modifications:build.modifications||[],BuildHistory:[...history,{label:`Before restoring ${build.label} — ${new Date().toLocaleDateString()}`,archivedAt:new Date().toISOString(),modifications:structuredClone(rows)}]},'Build restored; previous build backed up.');}
 if(loading)return <div className="auth-page">Loading modifications…</div>;
 return <Frame title="Build log & modifications" kicker="Primary build" subtitle="Organize modifications, track installation details, and review your previous builds." selected="Modifications" extra={<VehicleExportButton key={vehicle?.id} vehicle={vehicle} />}>
 {error&&<p className="form-message error-message">{error}</p>}{vehicle?<VehicleCard vehicle={vehicle}/>:<p>Add a vehicle in My Garage to begin.</p>}
 {vehicle && <BuildPlanner modifications={rows} />}
 <section className="garage-panel mod-log"><div className="garage-panel-heading"><div><p className="eyebrow">Modification log</p><h2>Your modifications</h2></div><input className="garage-search" type="search" aria-label="Search modifications" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search modifications…"/></div>
 <div className="mod-log-tabs" role="group" aria-label="Filter by status">
  {['All',...BUILD_STATUSES].map(s=><button type="button" key={s} className={`mod-log-tab ${s==='All'?'':statusClass(s)}${statusFilter===s?' active':''}`} aria-pressed={statusFilter===s} onClick={()=>setStatusFilter(s)}>{s}<span>{s==='All'?rows.length:statusCounts[s]||0}</span></button>)}
 </div>
 <fieldset className="mod-log-editor" disabled={busy}>
 {groups.map(group=><div className="mod-log-group" key={group.status}>
  <h3 className="mod-log-group-title"><span className={`mod-log-dot ${statusClass(group.status)}`} aria-hidden="true"/>{group.status}<small>{group.mods.length} · {modStatusHints[group.status]}</small></h3>
  <div className="mod-log-list">{group.mods.map(mod=><ModLogRow key={mod.index} mod={mod} update={update} remove={removeRow} autoFocus={mod.index===addedIndex}/>)}</div>
 </div>)}
 </fieldset>
 {!filtered.length&&<div className="mod-log-empty">{rows.length?<><strong>No matching modifications</strong><span>Try a different search or status filter.</span></>:<><strong>No modifications yet</strong><span>Add your first part to start your build log.</span></>}</div>}
 <div className="garage-actions mod-log-actions"><button className="secondary-button" disabled={busy||!vehicle} onClick={addRow}>＋ Add modification</button>{unsaved&&<span className="mod-log-unsaved" role="status">Unsaved changes</span>}<button className="primary-button" disabled={busy||!vehicle} onClick={()=>persist({Modifications:rows},'Build log saved.')}>{busy?'Saving…':'Save build log'}</button></div>{message&&<p className="form-message" role="status">{message}</p>}</section>
 <section className="garage-panel"><div className="garage-panel-heading"><div><p className="eyebrow">Build history</p><h2>Archived builds / previous versions</h2></div><button className="secondary-button" disabled={busy||!vehicle} onClick={archive}>＋ Archive current build</button></div>
 {[...history].reverse().map((b,i)=><div className="garage-archive-item" key={`${b.archivedAt}-${i}`}><button className="history-row garage-archive-toggle" onClick={()=>setOpen(open===i?null:i)} aria-expanded={open===i}><strong>{b.label||`Version ${history.length-i}`}</strong><span>{b.archivedAt?dateStr(b.archivedAt.slice(0,10)):'Unknown date'}</span><span>{b.modifications?.length||0} modifications</span><span>{open===i?'⌃':'⌄'} View build</span></button>{open===i&&<div className="garage-archive-detail">{(b.modifications||[]).map((m,j)=><div className="garage-archive-mod" key={j}><b>{typeof m==='string'?m:m.title}</b><span>{m.category||'Custom'}</span><span>{m.brand||'—'}</span><span>{m.status||'Installed'}</span></div>)}<button className="secondary-button" disabled={busy} onClick={()=>restore(b)}>Restore this version</button></div>}</div>)}
 {!history.length&&<p className="empty-state">Archive a build to preserve a snapshot of its modifications.</p>}</section>
 <Advisor />
 </Frame>;
}

export function MaintenancePage(){
 const {user}=useAuth();const {profile,loading,error}=useUserProfile();const v=getActiveVehicle(profile);
 const [draft,setDraft]=useState(null);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
 const services =
  draft?.id === v?.id
    ? (draft?.services ?? getVehicleServices(v))
    : getVehicleServices(v);

const reminders =
  draft?.id === v?.id
    ? (draft?.reminders ?? (v?.Reminders || []))
    : (v?.Reminders || []);
 const effectiveModMaintenancePlan = getEffectiveMaintenancePlan({ ...(v || {}), Reminders: reminders });
 function edit(nextServices=services,nextReminders=reminders){setDraft({id:v?.id,services:nextServices,reminders:nextReminders});setMessage('');}
 function update(i,k,value){edit(services.map((r,j)=>j===i?{...r,[k]:value}:r));}
 async function save(){const validation=maintenanceError(services,reminders);if(validation){setMessage(validation);return;}setBusy(true);try{await saveUserProfile(user.uid,payloadForActiveUpdate(profile,{Services:services,Reminders:reminders}));setDraft(null);setMessage('Maintenance history and intervals saved.');}catch(e){setMessage(`Could not save: ${e.message}`);}finally{setBusy(false);}}
 if(loading)return <div className="auth-page">Loading maintenance…</div>;
 return <Frame title="Maintenance & repairs" kicker="Vehicle health" subtitle="Track service history, repairs, and custom time or mileage reminders." selected="Maintenance" extra={<VehicleExportButton key={v?.id} vehicle={v} />}>
 {error&&<p className="form-message error-message">{error}</p>}{v?<VehicleCard vehicle={v}/>:<p>Add a vehicle in My Garage to begin.</p>}
 <div className="maintenance-summary"><div><small>HISTORY ENTRIES</small><strong>{services.length}</strong></div><div><small>CUSTOM REMINDERS</small><strong>{reminders.length}</strong></div><div><small>LAST SERVICE</small><strong>{pageDate(services)}</strong></div></div>

 <MaintenanceOverview key={`maintenance-overview-${v?.id || 'none'}`} vehicle={v} profile={profile} user={user} reminders={reminders} services={services} />
 <ModMaintenanceSection key={`mod-maintenance-${v?.id || 'none'}`} vehicle={v} profile={profile} user={user} />
 <section className="garage-panel"><div className="garage-panel-heading"><div><p className="eyebrow">Service & repair history</p><h2>Vehicle history</h2></div><button className="secondary-button" onClick={()=>edit([...services,defaultService()])}>＋ Add service / repair</button></div><div className="history-table-head"><span>Item</span><span>Type</span><span>Date</span><span>Mileage</span><span>Notes</span><span/></div>
 {services.map((r,i)=><div className="service-editor-row" key={i}><input value={r.name||''} onChange={e=>update(i,'name',e.target.value)} placeholder="Oil change, A/C repair…"/><select value={r.type||'Maintenance'} onChange={e=>update(i,'type',e.target.value)}><option>Maintenance</option><option>Repair</option></select><input type="date" max={todayLocalISO()} value={r.date||''} onChange={e=>update(i,'date',e.target.value)}/><input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={7} value={r.mileage??''} onChange={e=>update(i,'mileage',digitsOnly(e.target.value))} placeholder="Optional"/><input value={r.notes||''} onChange={e=>update(i,'notes',e.target.value)} placeholder="Details"/><button className="row-remove" aria-label="Remove service" onClick={()=>edit(services.filter((_,j)=>j!==i))}>×</button></div>)}
 <div className="garage-actions"><span className="field-hint">Date and mileage are optional (0–2,000,000 miles). Records are saved per vehicle.</span><button className="primary-button" disabled={!v||busy} onClick={save}>{busy?'Saving…':'Save history'}</button></div></section>
 <section className="garage-panel"><div className="garage-panel-heading"><div><p className="eyebrow">Custom intervals</p><h2>Maintenance reminders</h2><p className="field-hint">Set a mileage interval, a month interval, or both. Either can trigger a service reminder.</p></div><button className="secondary-button" onClick={()=>edit(services,[...reminders,{name:'',mileage:'',months:''}])}>＋ Add reminder</button></div>
 <p className="garage-validation-hint">Mileage: 500–100,000, steps of 500. Type months from 0.5–60, in steps of 0.5 (example: 6.5). At least one interval is required.</p>
 {reminders.map((r,i)=><LinkedReminderEditor key={i} reminder={r} activeReminder={effectiveModMaintenancePlan.reminders.find(x=>x.name===r.name)} services={services} currentMileage={v?.Mileage} onChange={(k,value)=>edit(services,reminders.map((x,j)=>i===j?{...x,[k]:value}:x))} onRemove={()=>edit(services,reminders.filter((_,j)=>j!==i))}/>)}
 {!effectiveModMaintenancePlan.reminders.length&&<p className="empty-state">Add an interval to track the next mileage or time-based service.</p>}<LinkedModReminders reminders={reminders} effective={effectiveModMaintenancePlan.reminders} services={services} currentMileage={v?.Mileage} /><div className="garage-actions"><button className="secondary-button" onClick={()=>edit(services,[...reminders,{name:'',mileage:'',months:''}])}>＋ Add custom reminder</button><button className="primary-button" disabled={!v||busy} onClick={save}>Save intervals</button></div>{message&&<p className="form-message" role="status">{message}</p>}</section>
 </Frame>;
}
