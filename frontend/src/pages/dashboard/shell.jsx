import { useState, useEffect } from "react";
import { ThemeToggle } from "../../theme.jsx";
import MonitorTab from "./monitor.jsx";
import TiersTab from "./tiers.jsx";
import ApiKeyTab from "./apikey.jsx";
import { clearSession } from "./helpers.jsx";

function signOut() {
	clearSession();
	window.location.replace("/signin");
}

// ─── Shell ──────
const TABS = [
	{ id: "monitor", label: "Monitor" },
	{ id: "tiers",   label: "Tier config" },
	{ id: "apikey",  label: "API key" },
];

function Dashboard() {
	const [activeTab, setActiveTab] = useState("monitor");
	const [monitorStatus, setMonitorStatus] = useState("connecting");
	const sessionOrg = localStorage.getItem("pulse_org") ?? "";
	
	useEffect(() => {
		const token = localStorage.getItem("pulse_token");
		if(!token) {
			window.location.replace("/signin");
			return;
		}
		
		if(!window.history.state?.pulseProtected) {
			window.history.replaceState({ pulseProtected: true }, "", "/dashboard");
			window.history.pushState({ pulseProtected: true }, "", "/dashboard");
		}
		function handlePopState() {
			alert("Session ended. Please sign in again.");
			clearSession();
			window.location.replace("/signin");
		}
		
		window.addEventListener("popstate", handlePopState);
		return () => window.removeEventListener("popstate", handlePopState);
	}, []);
	
	useEffect(() => {
		function handlePageShow(event) {
			if(event.persisted && !localStorage.getItem("pulse_token")) {
				window.location.replace("/signin");
			}
		}
		
		window.addEventListener("pageshow", handlePageShow);
		return () => window.removeEventListener("pageshow", handlePageShow);
	}, []);
	
	return (
		<main className="app-shell">
			{/*Top bar of dashboard*/}
			<header className="topbar">
				<a className="brand">
				<span className="brand-mark">P</span>
				<span>Pulse</span>
				</a>
				<div className="topbar-right">
				<div className="service-status">
					{activeTab === "monitor" && (
						<>
						<span className={`status-dot ${monitorStatus}`} />
						<span>
						{monitorStatus === "live"
							? (sessionOrg ? `Live monitor · ${sessionOrg}` : "Live monitor")
							: monitorStatus === "offline"
							? "Connection lost"
							: "Connecting"}
							</span>
						</>
					)}
					{activeTab === "tiers" && (
						<>
							<span className="status-dot neutral" />
							<span>Tier management{sessionOrg ? ` · ${sessionOrg}` : ""}</span>
						</>
					)}
					{activeTab === "apikey" && (
						<>
							<span className="status-dot neutral" />
							<span>API key{sessionOrg ? ` · ${sessionOrg}` : ""}</span>
						</>
					)}
					</div>
					<ThemeToggle />
					<button className="button dashboard-signout" type="button" onClick={signOut}>
						Sign out
					</button>
				</div>
			</header>

			{/* Hero section of dashboard*/}	
			<section className="hero">
				<div>
					<p className="eyebrow">Dashboard</p>
					<h1>Request pulse</h1>
					<p className="hero-copy">
					{sessionOrg
						? `A live read on clients in ${sessionOrg} moving through the rate limiter.`
						: "A live read on the clients moving through the rate limiter."}
					</p>
				</div>
				<div className="refresh-note">
					<span className="refresh-ring" />
					<span>Updates every second</span>
				</div>
			</section>

			{/*Tab switching on dashboard*/}	
			<nav className="dash-tabs" role="tablist" aria-label="Dashboard sections">
				{TABS.map((tab) => (
					<button
						key={tab.id}
						role="tab"
						aria-selected={activeTab === tab.id}
						className={`dash-tab ${activeTab === tab.id ? "active" : ""}`}
						onClick={() => setActiveTab(tab.id)}
					>
					{tab.label}
					</button>
				))}
			</nav>
			
			{/*Individual tab panel*/}
			<div className="dashboard-content" role="tabpanel">
				{activeTab === "monitor" && (
					<MonitorTab sessionOrg={sessionOrg} onStatus={setMonitorStatus} />
				)}
				{activeTab === "tiers" && <TiersTab sessionOrg={sessionOrg} />}
				{activeTab === "apikey" && <ApiKeyTab sessionOrg={sessionOrg} />}
			</div>
		</main>
	);
}
		
export default Dashboard;