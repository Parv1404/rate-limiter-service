import { useEffect, useState } from "react";
import { ThemeToggle } from "../theme.jsx";

const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

function AuthPage({ mode }) {
	const isSignUp = mode === "signup";
	const isDirectVerify = mode === "verify-otp";
	
	const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
	const initialEmail = urlParams?.get("email") || "";
	
	const [step, setStep] = useState(isDirectVerify ? "otp" : "form");
	const [pendingEmail, setPendingEmail] = useState(initialEmail);
	const [manualEmail, setManualEmail] = useState(initialEmail);
	const [pendingOrg, setPendingOrg] = useState("");
	const [otp, setOtp] = useState("");
	const [unverifiedEmail, setUnverifiedEmail] = useState("");
	
	const [status, setStatus] = useState({ type: "", message: "" });
	const [submitting, setSubmitting] = useState(false);
	const [resending, setResending] = useState(false);
	const [cooldown, setCooldown] = useState(0);
	
	// Timer countdown for resending OTP
	useEffect(() => {
		if (cooldown <= 0) return;
		const timer = setInterval(() => {
			setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
		}, 1000);
		return () => clearInterval(timer);
	}, [cooldown]);
	
	async function submitAuthForm(event) {
		event.preventDefault();
		setStatus({ type: "", message: "" });
		setUnverifiedEmail("");
		setSubmitting(true);
		
		const form = event.currentTarget;
		const formData = new FormData(form);
		const emailVal = (formData.get("email") || "").toString().trim().toLowerCase();
		const passwordVal = (formData.get("password") || "").toString();
		
		const payload = {
			email: emailVal,
			password: passwordVal,
		};
		
		if(isSignUp) {
			payload.orgName = (formData.get("orgName") || "").toString().trim();
		}
		
		const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
		try {
			if(!emailRegex.test(payload.email)) {
				throw new Error("Please enter a valid email address.");
			}
			
			const response = await fetch(`${API_URL}/api/${isSignUp ? "signup" : "signin"}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});
			
			const result = await response.json().catch(() => ({}));
			
			if (!response.ok) {
				if(response.status === 403 && result.requiresVerification) {
					setUnverifiedEmail(result.email || payload.email);
				}
				throw new Error(result.message || "Unable to submit the form.");
			}
			
			if(isSignUp) {
				// Sign-up initiates OTP verification flow
				setPendingEmail(payload.email);
				setPendingOrg(payload.orgName);
				setStep("otp");
				setCooldown(30);
				setStatus({
					type: "success",
					message: result.message || "Verification code sent! Please check your email.",
				});
			} else {
				// Sign-in success
				setStatus({
					type: "success",
					message: result.message || "Signed in successfully.",
				});
				form.reset();
				if (result.token) {
					localStorage.setItem("pulse_token", result.token);
				}
				const signInOrg = result.org_name;
				if (signInOrg) {
					localStorage.setItem("pulse_org", signInOrg);
				}
				window.location.assign("/dashboard/shell");
			}
		} catch(error) {
			setStatus({ type: "error", message: error.message || "Something went wrong. Please try again." });
		} finally {
			setSubmitting(false);
		}
	}
	
	async function submitOtp(event) {
		event.preventDefault();
		setStatus({ type: "", message: "" });
		setSubmitting(true);
		
		const targetEmail = (pendingEmail || manualEmail).trim().toLowerCase();
		
		if(!targetEmail) {
			setStatus({ type: "error", message: "Please provide your email address." });
			setSubmitting(false);
			return;
		}
		
		if(otp.length !== 6) {
			setStatus({ type: "error", message: "Please enter the complete 6-digit OTP." });
			setSubmitting(false);
			return;
		}
		
		try {
			const response = await fetch(`${API_URL}/api/verify-otp`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ email: targetEmail, otp: otp.trim() }),
			});
			
			const result = await response.json().catch(() => ({}));
			
			if(!response.ok) {
				throw new Error(result.message || "Verification failed. Please try again.");
			}
			
			setStatus({
				type: "success",
				message: "Email verified successfully! Setting up your workspace...",
			});
			
			const orgToSave = result.org_name || pendingOrg;
			if(orgToSave) {
				localStorage.setItem("pulse_org", orgToSave);
			}
			if(result.token) {
				localStorage.setItem("pulse_token", result.token);
			}
			if(result.api_key) {
				sessionStorage.setItem("pulse_api_key", result.api_key);
			}

			
			
			setTimeout(() => {
				window.history.replaceState({}, "", "/dashboard/shell");
				window.location.assign("/dashboard/shell");
			}, 700);
		} catch (error) {
			setStatus({ type: "error", message: error.message || "Failed to verify OTP." });
		} finally {
			setSubmitting(false);
			setStatus({ type: "", message: "" });
		}
	}
	
	async function handleResendOtp() {
		const targetEmail = (pendingEmail || manualEmail).trim().toLowerCase();
		if (!targetEmail) {
			setStatus({ type: "error", message: "Please provide your email address to resend OTP." });
			return;
		}
		
		if (cooldown > 0 || resending) return;
		
		setResending(true);
		setStatus({ type: "", message: "" });
		
		try {
			const response = await fetch(`${API_URL}/api/resend-otp`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ email: targetEmail }),
			});
			
			const result = await response.json().catch(() => ({}));
			
			if (!response.ok) {
				throw new Error(result.message || "Failed to resend verification code.");
			}
			
			setCooldown(30);
			setStatus({
				type: "success",
				message: result.message || "A new verification code has been sent to your email.",
			});
		} catch (error) {
			setStatus({ type: "error", message: error.message || "Unable to resend OTP." });
		} finally {
			setResending(false);
		}
	}
	
	const effectiveEmail = pendingEmail || manualEmail;
	
	return (
		<main className="auth-shell">
			<header className="auth-topbar">
				<a className="brand" href="/">
					<span className="brand-mark">P</span>
					<span>Pulse</span>
				</a>
				<div className="auth-topbar-right">
					<a className="text-link" href="/">Back to home</a>
					<ThemeToggle />
				</div>
			</header>
		
			<section className="auth-content">
				<div className="auth-intro">
					<p className="eyebrow">
						{step === "otp"
							? "Verification"
							: isSignUp
							? "Start in minutes"
							: "Welcome back"}
					</p>
					<h1>
						{step === "otp" ? (
							<>
								Confirm your<br />
								<em>identity.</em>
							</>
						) : isSignUp ? (
							<>
								Protect your APIs<br />
								<em>with clarity.</em>
							</>
						) : (
							<>
								Good to see<br />
								<em>you again.</em>
							</>
						)}
					</h1>
					<p className="auth-intro-copy">
						{step === "otp"
							? "One quick check to secure your account and finish setting up your workspace."
							: isSignUp
							? "Create your workspace, configure your rate limits, and get a clearer view of your API traffic."
							: "Sign in to manage your rate limits and keep an eye on API traffic."}
					</p>
				</div>
					
				{step === "otp" ? (
					/* ── OTP Verification Card ── */
					<form className="auth-card" onSubmit={submitOtp}>
					<div className="auth-card-heading">
					<h2>Verify your email</h2>
					<span>
					{effectiveEmail ? (
						<>We sent a 6-digit code to <strong>{effectiveEmail}</strong></>
					) : (
						"Enter your email and the 6-digit code sent to you"
					)}
					</span>
					</div>
					
					{!pendingEmail && (
						<label className="field">
						<span>Work email</span>
						<input
						type="email"
						value={manualEmail}
						onChange={(e) => setManualEmail(e.target.value)}
						placeholder="you@company.com"
						required
						/>
						</label>
					)}
					
					<label className="field">
					<span>6-digit verification code</span>
					<input
					className="otp-input"
					type="text"
					inputMode="numeric"
					autoComplete="one-time-code"
					pattern="[0-9]*"
					maxLength={6}
					value={otp}
					onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
					placeholder="••••••"
					autoFocus
					required
					/>
					</label>
					
					{status.message && (
						<p className={`auth-status ${status.type}`} role={status.type === "error" ? "alert" : "status"}>
						{status.message}
						</p>
					)}
					
					<button className="button auth-submit" type="submit" disabled={submitting || otp.length !== 6}>
					{submitting ? "Verifying..." : "Verify & proceed"} {!submitting && <span aria-hidden="true">→</span>}
					</button>
					
					<div className="otp-actions">
					{isSignUp ? (
						<button
						type="button"
						className="otp-back-btn"
						onClick={() => {
							setStep("form");
							setStatus({ type: "", message: "" });
						}}
						>
						← Edit signup details
						</button>
					) : (
						<a href={isSignUp ? "/signup" : "/signin"} className="otp-back-btn">
						← Back to {isSignUp ? "sign up" : "sign in"}
						</a>
					)}
					
					<button
					type="button"
					className="otp-resend-btn"
					onClick={handleResendOtp}
					disabled={resending || cooldown > 0}
					>
					{resending
						? "Sending..."
						: cooldown > 0
						? `Resend in ${cooldown}s`
						: "Resend code"}
						</button>
						</div>
						</form>
					) : (
						/* ── Signup / Signin Card ── */
						<form className="auth-card" onSubmit={submitAuthForm}>
						<div className="auth-card-heading">
						<h2>{isSignUp ? "Create your account" : "Sign in to Pulse"}</h2>
						</div>
						
						{isSignUp && (
							<label className="field">
							<span>Organization name</span>
							<input
							type="text"
							name="orgName"
							autoComplete="name"
							placeholder="ABC Pvt Ltd"
							defaultValue={pendingOrg}
							required
							/>
							</label>
						)}
						<label className="field">
						<span>Work email</span>
						<input
						type="email"
						name="email"
						autoComplete="email"
						placeholder="you@company.com"
						defaultValue={pendingEmail}
						required
						/>
						</label>
						<label className="field">
						<span>Password</span>
						<input
						type="password"
						name="password"
						autoComplete={isSignUp ? "new-password" : "current-password"}
						placeholder="••••••••"
						required
						/>
						</label>
						
						{status.message && (
							<p className={`auth-status ${status.type}`} role={status.type === "error" ? "alert" : "status"}>
							{status.message}
							</p>
						)}
						
						{unverifiedEmail && (
							<button
							type="button"
							className="button auth-submit auth-verify-button"
							onClick={() => {
								setPendingEmail(unverifiedEmail);
								setStep("otp");
								setStatus({
									type: "info",
									message: `Enter the 6-digit code sent to ${unverifiedEmail} or click Resend code.`
								});
							}}
							>
							Verify email now →
							</button>
						)}
						
						<button className="button auth-submit" type="submit" disabled={submitting}>
						{submitting ? "Submitting..." : isSignUp ? "Create account" : "Sign in"}{" "}
						{!submitting && <span aria-hidden="true">→</span>}
						</button>
						
						
						<p className="auth-switch">
						{isSignUp ? "Already have an account?" : "New to Pulse?"}{" "}
						<a href={isSignUp ? "/signin" : "/signup"}>
						{isSignUp ? "Sign in" : "Create an account"}
						</a>
						</p>
						</form>
					)}
				</section>
		</main>
	);
}
		
		export default AuthPage;
		
