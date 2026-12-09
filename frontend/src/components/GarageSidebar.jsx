import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import useAuth from '../hooks/useAuth.js';
import useUserProfile from '../hooks/useUserProfile.js';
import { auth, localDemoMode } from '../lib/firebase.js';
import { activeIndex, getVehicles, payloadForVehicles, vehicleLabel } from '../lib/vehicleData.js';
import { saveUserProfile } from '../lib/userProfile.js';
import { getUserPhotoUrl, getVehiclePhotoUrl } from '../lib/profileImages.js';
import UserAvatar from './UserAvatar.jsx';
import UserProfileModal from './UserProfileModal.jsx';

const paths = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  car: <><path d="m5 17-1-1v-5l2-5h12l2 5v5l-1 1"/><path d="M5 11h14M7 17v2M17 17v2"/><circle cx="7.5" cy="14" r=".5"/><circle cx="16.5" cy="14" r=".5"/></>,
  bolt: <path d="m13 2-8 12h7l-1 8 8-12h-7Z"/>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
  map: <><path d="m3 6 5-3 8 3 5-3v15l-5 3-8-3-5 3Z"/><path d="M8 3v15M16 6v15"/></>,
  chevron: <path d="m9 18 6-6-6-6"/>,
  check: <path d="m5 12 4 4L19 6"/>,
};
function Icon({name,size=18}) {return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>}
const entries=[
  ['/dashboard','grid','Overview'],
  ['/vehicle','car','My garage'],
  ['/modifications','bolt','Modifications'],
  ['/maintenance','calendar','Maintenance'],
  ['/shops','map','Find shops'],
];
export default function GarageSidebar({selected=''}) {
  const [toast,setToast]=useState('');
  const [profileModalOpen,setProfileModalOpen]=useState(false);
  const {user}=useAuth();
  const {profile}=useUserProfile();
  const navigate=useNavigate();
  const vehicles=getVehicles(profile);
  const index=activeIndex(profile,vehicles);
  const active=vehicles[index];
  function notify(message) {
    setToast(message);
    window.setTimeout(()=>setToast(''),2200);
  }
  async function handleVehicleChange(event) {
    const nextIndex = Number(event.target.value);
    if (!user || !profile || !vehicles[nextIndex] || nextIndex === index) return;
    try {
      await saveUserProfile(user.uid, payloadForVehicles(profile, vehicles, nextIndex));
    } catch (error) {
      notify(`Could not switch vehicles: ${error.message}`);
    }
  }
  const displayName=profile?.name||user?.displayName||user?.email?.split('@')[0]||'Driver';
  const userPhotoUrl=getUserPhotoUrl(profile,user);
  const activeVehiclePhotoUrl=getVehiclePhotoUrl(active);
  return <><aside className="sidebar garage-sidebar-unified">
    <Link className="brand" to="/dashboard"><span className="brand-mark"><Icon name="bolt" size={17}/></span><span>GARAGE<span>IQ</span></span></Link>
    <nav><p className="eyebrow">Workspace</p>{entries.map(([url,glyph,name])=><Link className={`nav-item ${selected===name?'active':''}`} to={url} key={url}><Icon name={glyph}/><span>{name}</span></Link>)}</nav>
    <div className="garage-switcher">
      <p className="eyebrow">Active vehicle</p>
      {active ? <div className="garage-vehicle-combo"><button className="garage-vehicle-combo-profile" onClick={()=>navigate('/vehicle')} title="View vehicle profile"><span className="mini-car"><img src={activeVehiclePhotoUrl} alt="" /></span><span><strong>{active.Nickname||vehicleLabel(active)}</strong><small>Vehicle profile</small></span></button><select aria-label="Switch active vehicle" title="Switch active vehicle" value={index} onChange={handleVehicleChange}>{vehicles.map((vehicle, vehicleIndex)=><option key={vehicle.id||vehicleIndex} value={vehicleIndex}>{vehicle.Nickname||vehicleLabel(vehicle)}</option>)}</select></div>:<button className="garage-add-vehicle" onClick={()=>navigate('/vehicle')}>Add a vehicle</button>}
    </div>
    <div className="sidebar-footer"><button type="button" className="sidebar-profile-trigger" onClick={()=>setProfileModalOpen(true)} title="Edit driver profile & photo"><UserAvatar photoUrl={userPhotoUrl} displayName={displayName} /><div><strong>{displayName}</strong><span>{user?.email}</span></div></button><button onClick={async()=>{if(localDemoMode){notify('Local demo mode is active.');return;}await signOut(auth);navigate('/login');}} aria-label="Sign out">Sign out</button></div>
  </aside><UserProfileModal open={profileModalOpen} onClose={()=>setProfileModalOpen(false)} user={user} profile={profile} displayName={displayName} currentPhotoUrl={userPhotoUrl} onSaved={notify} />{toast&&<div className="toast" role="status"><Icon name="check" size={16}/>{toast}</div>}</>;
}
