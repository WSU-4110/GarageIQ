import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import useAuth from "../hooks/useAuth.js";
import useUserProfile from "../hooks/useUserProfile.js";
import { auth, localDemoMode } from "../lib/firebase.js";
import { formatStoredDate } from "../lib/profileDates.js";
import { activeIndex, getVehicles, payloadForVehicles } from "../lib/vehicleData.js";
import { saveUserProfile } from "../lib/userProfile.js";
import { calculateReminder } from "../lib/maintenanceRules.js";
import { getCheckWorkflow, getVisibleReminders } from "../lib/maintenanceWorkflow.js";
import { getUserPhotoUrl, getVehiclePhotoUrl } from "../lib/profileImages.js";
import { normalizeModifications, parseCost } from "../lib/buildPlanner.js";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const formatCost = (value) => {
  const cost = parseCost(value);
  return cost === null ? "" : currency.format(cost);
};
import UserAvatar from "../components/UserAvatar.jsx";
import UserProfileModal from "../components/UserProfileModal.jsx";

const paths = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  car: <><path d="m5 17-1-1v-5l2-5h12l2 5v5l-1 1" /><path d="M5 11h14M7 17v2M17 17v2" /><circle cx="7.5" cy="14" r=".5" /><circle cx="16.5" cy="14" r=".5" /></>,
  wrench: <path d="M14.7 6.3a4 4 0 0 0-5-5L12 3.6 9.6 6 7.3 3.7a4 4 0 0 0 5 5L5 16l-2 5 5-2 7.3-7.3a4 4 0 0 0-.6-5.4Z" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  map: <><path d="m3 6 5-3 8 3 5-3v15l-5 3-8-3-5 3Z" /><path d="M8 3v15M16 6v15" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
  bolt: <path d="m13 2-8 12h7l-1 8 8-12h-7Z" />,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  chevron: <path d="m9 18 6-6-6-6" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  x: <path d="m6 6 12 12M18 6 6 18" />,
};

function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

const navItems = [
  { label: "Overview", icon: "grid" },
  { label: "My garage", icon: "car" },
  { label: "Modifications", icon: "bolt" },
  { label: "Maintenance", icon: "calendar" },
  { label: "Find shops", icon: "map" },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile, loading, error } = useUserProfile();
  const [active, setActive] = useState("Overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const displayName =
    profile?.name || user?.displayName || user?.email?.split("@")[0] || "Driver";
  const vehicleName = profile?.Car?.trim() || "";
  const vehicles = getVehicles(profile);
  const vehicleIndex = activeIndex(profile, vehicles);
  const activeVehicle = vehicles[vehicleIndex];
  const modCheckWorkflow = getCheckWorkflow(activeVehicle);
  const maintenanceItems = getVisibleReminders(activeVehicle).visible
    .map((reminder, index) => {
      const status = calculateReminder(
        reminder,
        Array.isArray(activeVehicle?.Services) ? activeVehicle.Services : [],
        activeVehicle?.Mileage
      );
      const detail = [
        status.mileageText !== "No mileage interval" ? status.mileageText : "",
        status.nextDate ? `Due ${status.nextDate}` : "",
      ].filter(Boolean).join(" · ");

      return {
        reminder,
        status,
        detail: detail || (status.needsBaseline ? "Add a matching service record to calculate" : "No calculated target"),
        index,
      };
    })
    .sort((a, b) => {
      const priority = (status) => status.overdue ? 0 : status.dueNow ? 1 : status.dueSoon ? 2 : status.needsBaseline ? 3 : 4;
      return priority(a.status) - priority(b.status) || a.index - b.index;
    })
    .slice(0, 3);
  const modifications = (Array.isArray(profile?.Modifications) ? profile.Modifications : [])
    .map((modification, index) => {
      if (typeof modification === "string") {
        return {
          title: modification,
          category: "Modification",
          date: "",
          price: "—",
          status: "Saved",
          index,
        };
      }

      return {
        title: modification?.title || modification?.name || "Modification",
        category: modification?.category || "Modification",
        date: modification?.date || "",
        price: formatCost(modification?.status === "Installed"
          ? modification?.actualCost ?? modification?.estimatedCost
          : modification?.estimatedCost) || "—",
        status: modification?.status || "Saved",
        index,
      };
    });
  const recentModifications = modifications.slice(0, 3);
  const plannerStatusOrder = { Planned: 0, Researching: 1 };
  const plannerPriorityOrder = { High: 0, Medium: 1, Low: 2 };
  const plannedModifications = normalizeModifications(activeVehicle?.Modifications)
    .map((modification, index) => ({ ...modification, index }))
    .filter((mod) => mod.title && Object.hasOwn(plannerStatusOrder, mod.status))
    .sort((a, b) => plannerStatusOrder[a.status] - plannerStatusOrder[b.status]
      || (plannerPriorityOrder[a.priority] ?? 3) - (plannerPriorityOrder[b.priority] ?? 3)
      || a.index - b.index);
  const [nextPlanned, ...laterPlanned] = plannedModifications;
  const plannedCosts = plannedModifications.map((mod) => parseCost(mod.estimatedCost)).filter((cost) => cost !== null);
  const plannedTotal = plannedCosts.length ? plannedCosts.reduce((sum, cost) => sum + cost, 0) : null;
  const userPhotoUrl = getUserPhotoUrl(profile, user);
  const activeVehiclePhotoUrl = getVehiclePhotoUrl(activeVehicle);

  const notify = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2200);
  };

  async function handleVehicleChange(event) {
    const nextIndex = Number(event.target.value);
    if (!user || !profile || !vehicles[nextIndex] || nextIndex === vehicleIndex) return;
    try {
      await saveUserProfile(user.uid, payloadForVehicles(profile, vehicles, nextIndex));
    } catch (switchError) {
      notify(`Could not switch vehicles: ${switchError.message}`);
    }
  }

  async function handleSignOut() {
    if (localDemoMode) {
      notify("Local demo mode is active.");
      return;
    }
    try {
      await signOut(auth);
      navigate("/login", { replace: true });
    } catch (signOutError) {
      notify(`Could not sign out: ${signOutError.message}`);
    }
  }

  if (loading) {
    return <div className="auth-page"><p role="status">Loading your garage...</p></div>;
  }

  if (error) {
    return (
      <div className="auth-page">
        <section className="auth-card">
          <p className="form-message error-message" role="alert">{error}</p>
          <button className="primary-button auth-submit" onClick={handleSignOut}>Sign out</button>
        </section>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className={menuOpen ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <span className="brand-mark"><Icon name="bolt" size={17} /></span>
          <span>GARAGE<span>IQ</span></span>
        </div>
        <button className="close-menu" onClick={() => setMenuOpen(false)} aria-label="Close menu"><Icon name="x" /></button>

        <nav>
          <p className="eyebrow">Workspace</p>
          {navItems.map((item) => (
            <button
              key={item.label}
              className={`nav-item ${active === item.label ? "active" : ""}`}

              onClick={() => {
                if (item.label === "Find shops") navigate("/shops");
                else if (item.label === "My garage") navigate("/vehicle");
                else if (item.label === "Modifications") navigate("/modifications");
                else if (item.label === "Maintenance") navigate("/maintenance");
                else setActive(item.label);
                setMenuOpen(false);
              }}
            >
              <Icon name={item.icon} /><span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="garage-switcher">
          <p className="eyebrow">Active vehicle</p>
          {activeVehicle ? <div className="garage-vehicle-combo"><button className="garage-vehicle-combo-profile" onClick={() => navigate("/vehicle")} title="View vehicle profile">
            <span className="mini-car"><img src={activeVehiclePhotoUrl} alt="" /></span>
            <span><strong>{activeVehicle.Nickname || vehicleName}</strong><small>Vehicle profile</small></span>
          </button><select aria-label="Switch active vehicle" title="Switch active vehicle" value={vehicleIndex} onChange={handleVehicleChange}>{vehicles.map((vehicle, index) => <option key={vehicle.id || index} value={index}>{vehicle.Nickname || [vehicle.Year, vehicle.Make, vehicle.Model, vehicle.Trim].filter(Boolean).join(" ") || vehicle.Car || "New vehicle"}</option>)}</select></div> : <button onClick={() => navigate("/vehicle")}><span><strong>Add your vehicle</strong><small>Vehicle profile</small></span></button>}
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-profile-trigger"
            onClick={() => setProfileModalOpen(true)}
            title="Edit driver profile & photo"
          >
            <UserAvatar photoUrl={userPhotoUrl} displayName={displayName} />
            <div><strong>{displayName}</strong><span>{user?.email}</span></div>
          </button>
          <button onClick={handleSignOut} aria-label="Sign out" title="Sign out">Sign out</button>
        </div>
      </aside>

      <main>
        <header className="topbar">
          <button className="menu-button" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <div className="mobile-brand">GARAGE<span>IQ</span></div>
          <div className="header-actions">
            <button className="icon-button" aria-label="Notifications" onClick={() => notify("Notifications are not connected yet.")}><Icon name="bell" /></button>
          </div>
        </header>

        <div className="content">
          <section className="welcome">
            <div>
              <p className="eyebrow orange">{new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())}</p>
              <h1>{active === "Overview" ? `Welcome back, ${displayName}.` : active}</h1>
              <p>{active === "Overview" ? "Here’s what’s happening in your garage." : `Everything you need to manage your ${active.toLowerCase()}.`}</p>
            </div>
            <button className="secondary-button" onClick={() => notify("Build sheet export is not connected yet.")}><Icon name="arrow" /> Export build sheet</button>
          </section>

          <section className="hero-card">
            <img src={activeVehiclePhotoUrl} alt={vehicleName || "Vehicle in a workshop"} />
            <div className="hero-shade" />
            <div className="car-title">
              <span className="status-dot">PRIMARY BUILD</span>
              <h2>{vehicleName || "Add your vehicle profile"}</h2>
              <p>{vehicleName ? "Vehicle details saved to your garage" : "Add your vehicle to start building your garage"}</p>
            </div>
            <div className="hero-stats">
              <div><small>MODIFICATIONS</small><strong>{modifications.length}</strong><em>saved to your profile</em></div>
              <div><small>LAST OIL SERVICE</small><strong>{formatStoredDate(profile?.LastOilChange)}</strong><em>from your service history</em></div>
            </div>
          </section>

          <section className="dashboard-grid">
            <div className="panel activity-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">Build log</p><h3>Recent modifications</h3></div>
                <button onClick={() => navigate("/modifications")}>View all <Icon name="arrow" size={15} /></button>
              </div>
              <div className="mod-list">
                {recentModifications.length ? recentModifications.map((mod) => (
                  <div className="mod-row" key={`${mod.title}-${mod.index}`}>
                    <div className={`mod-icon mod-${mod.index % 3}`}><Icon name={mod.index % 3 === 0 ? "bolt" : mod.index % 3 === 1 ? "wrench" : "car"} /></div>
                    <div className="mod-copy"><strong>{mod.title}</strong><span>{mod.category}{mod.date ? ` · ${mod.date}` : ""}</span></div>
                    <span className="installed"><Icon name="check" size={12} /> {mod.status}</span>
                    <strong className="price">{mod.price}</strong>
                  </div>
                )) : <p className="empty-state">No modifications saved yet. Add them from your vehicle profile.</p>}
              </div>
            </div>

            <div className="panel health-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">Vehicle health</p><h3>Maintenance recommendations</h3></div>
                <button onClick={() => navigate("/maintenance")}>Edit history <Icon name="arrow" size={15} /></button>
              </div>
              {maintenanceItems.length ? maintenanceItems.map(({ reminder, status, detail, index }) => (
                <div className="service-item maintenance-recommendation" key={`${reminder.name}-${index}`}>
                  <div className="service-icon"><Icon name="calendar" /></div>
                  <div><strong>{reminder.name || "Maintenance service"}</strong><span>{detail}{reminder.modBased ? ' · Modified schedule' : ''}</span></div>
                  <b className={`maintenance-status ${status.overdue || status.dueNow ? "is-due" : status.dueSoon ? "is-soon" : status.needsBaseline ? "is-needs-history" : "is-upcoming"}`}>
                    {status.overdue ? "Overdue" : status.dueNow ? "Due now" : status.dueSoon ? "Due soon" : status.needsBaseline ? "Needs service history" : "Upcoming"}
                  </b>
                </div>
              )) : <p className="maintenance-empty">No maintenance recommendations available. Add a saved interval to create a schedule.</p>}
              {modCheckWorkflow.items.length > 0 && (
                <div className="service-item maintenance-recommendation">
                  <div className="service-icon"><Icon name="wrench" /></div>
                  <div><strong>{modCheckWorkflow.pending.length} modification checks remaining</strong><span>{modCheckWorkflow.scheduled.length} scheduled · {modCheckWorkflow.completed.length} completed · {modCheckWorkflow.ignored.length} ignored</span></div>
                  <button className="secondary-button" type="button" onClick={() => navigate('/maintenance')}>Review</button>
                </div>
              )}
              <p className="maintenance-disclaimer">Based on your saved intervals and service history. Follow your owner’s manual and a qualified service professional’s guidance.</p>
              <button className="full-button" onClick={() => navigate("/maintenance")}>Edit service history <Icon name="arrow" size={15} /></button>
            </div>

            <div className="panel planner-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">Next up</p><h3>Build planner</h3></div>
                <button onClick={() => navigate("/modifications")}>Open planner <Icon name="arrow" size={15} /></button>
              </div>
              {nextPlanned ? <>
                <div className="planned-card">
                  <div className="planned-top"><span>{nextPlanned.status.toUpperCase()}</span><strong>{formatCost(nextPlanned.estimatedCost) ? `${formatCost(nextPlanned.estimatedCost)} est.` : "No estimate yet"}</strong></div>
                  <h4>{nextPlanned.title}</h4>
                  {(nextPlanned.brand || nextPlanned.notes) && <p>{[nextPlanned.brand, nextPlanned.notes].filter(Boolean).join(" · ")}</p>}
                  <div className="tags"><span>{nextPlanned.category}</span>{nextPlanned.priority && <span>{nextPlanned.priority} priority</span>}</div>
                </div>
                {laterPlanned.slice(0, 2).map((mod) => (
                  <div className="planned-card compact" key={`${mod.title}-${mod.index}`}>
                    <div><span className="small-icon"><Icon name="clock" size={16} /></span><div><h4>{mod.title}</h4><p>{[mod.category, mod.status, mod.priority && `${mod.priority} priority`].filter(Boolean).join(" · ")}</p></div></div>
                    {(formatCost(mod.estimatedCost) || mod.brand) && <strong>{formatCost(mod.estimatedCost) || mod.brand}</strong>}
                  </div>
                ))}
                <p className="planner-total">{plannedModifications.length} {plannedModifications.length === 1 ? "mod" : "mods"} in your plan{plannedTotal != null ? ` · ${currency.format(plannedTotal)} estimated` : ""}</p>
              </> : <p className="empty-state">No planned modifications yet. Set a modification to Planned or Researching to add it to your build plan.</p>}
            </div>

            <div className="panel shop-panel">
              <div className="shop-photo" />
              <div className="shop-content">
                <div className="panel-heading"><div><p className="eyebrow">Performance shops</p><h3>Find a trusted workshop</h3></div></div>
                <p>Search by ZIP code or city, service type and your vehicle make.</p>
                <div className="shop-meta"><span>Listings from Google Maps</span></div>
                <button className="full-button dark" onClick={() => navigate("/shops")}>Find shops <Icon name="arrow" size={15} /></button>
              </div>
            </div>
          </section>
        </div>
      </main>

      {menuOpen && <button className="backdrop" onClick={() => setMenuOpen(false)} aria-label="Close menu" />}
      <UserProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        user={user}
        profile={profile}
        displayName={displayName}
        currentPhotoUrl={userPhotoUrl}
        onSaved={notify}
      />
      {toast && <div className="toast"><Icon name="check" size={16} />{toast}</div>}
    </div>
  );
}
