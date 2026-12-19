import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { authApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { PasswordChecklist, isStrongPassword } from "../auth/passwordPolicy";
import { ErrorAlert } from "../components/ui";
import Icon from "../components/icons";
import { AuthShell, IconInput } from "./Login";

// Account recovery and verification (backend 14a/14c). The backend emails a one-time code
// ("Reset Token" / "Verification Token"). It is delivered only when SMTP is configured: without SMTP
// the backend does not record these two emails in the Email Log (reported to the backend).

/** /forgot-password: ask for a reset code by email. */
export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authApi.requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Reset your" accent="password" text="We will email you a one-time reset code. It is valid for 30 minutes.">
      <div className="auth-card-head">
        <h2>Forgot password</h2>
        <p className="muted">Enter the email address of your account.</p>
      </div>
      <ErrorAlert error={error} />
      {sent ? (
        <div className="stack">
          <div className="alert alert-success">
            If an account exists for <strong>{email}</strong>, a reset code has been sent. Check your inbox, then enter the code on the next page.
          </div>
          <Link to={`/reset-password?email=${encodeURIComponent(email.trim())}`} className="btn btn-primary btn-block btn-lg">I have a reset code</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="stack">
          <IconInput icon="mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" autoComplete="email" aria-label="Email" />
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? "Sending…" : "Send reset code"}</button>
          <Link to="/reset-password" className="link-btn center">I already have a code</Link>
        </form>
      )}
      <div className="or-divider"><span>or</span></div>
      <Link to="/login" className="btn btn-outline btn-block btn-lg">Back to login</Link>
    </AuthShell>
  );
}

/** /reset-password?token=…: choose a new password with the emailed code. */
export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get("token") || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const email = params.get("email") || "";
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async (e) => {
    e.preventDefault();
    if (mismatch || !isStrongPassword(password, email)) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.confirmPasswordReset(token.trim(), password);
      navigate("/login", { replace: true, state: { message: "Your password has been changed. Log in with the new password." } });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Choose a new" accent="password" text="Use the reset code from the email. Other sessions stay signed out until they log in again.">
      <div className="auth-card-head">
        <h2>Reset password</h2>
        <p className="muted">Paste the code from the email and choose a new password.</p>
      </div>
      <ErrorAlert error={error} />
      <form onSubmit={submit} className="stack">
        <IconInput icon="lock" required value={token} onChange={(e) => setToken(e.target.value)} placeholder="Reset code" aria-label="Reset code" autoComplete="one-time-code" />
        <IconInput
          icon="lock"
          type={showPw ? "text" : "password"}
          required
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="New password"
          aria-label="New password"
          autoComplete="new-password"
          trailing={
            <button type="button" className="input-trailing" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide password" : "Show password"}>
              <Icon name={showPw ? "eyeOff" : "eye"} size={18} />
            </button>
          }
        />
        <PasswordChecklist password={password} email={email} />
        <IconInput icon="lock" type={showPw ? "text" : "password"} required value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat new password" aria-label="Repeat new password" autoComplete="new-password" />
        {mismatch && <div className="field-hint error-text">The passwords do not match.</div>}
        <button className="btn btn-primary btn-block btn-lg" disabled={busy || mismatch || !token.trim() || !isStrongPassword(password, email)}>
          {busy ? "Saving…" : "Set new password"}
        </button>
      </form>
      <div className="or-divider"><span>or</span></div>
      <Link to="/forgot-password" className="btn btn-outline btn-block btn-lg">Send a new code</Link>
    </AuthShell>
  );
}

/** /verify-email?token=…: confirm the email address (works logged in or out). */
export function VerifyEmail() {
  const [params] = useSearchParams();
  const { user, refreshSession } = useAuth();
  const [token, setToken] = useState(params.get("token") || "");
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const verify = async (code) => {
    setBusy(true);
    setError(null);
    try {
      await authApi.confirmEmailVerification(code.trim());
      setDone(true);
      if (user) await refreshSession?.();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  // A link with ?token= verifies at once.
  useEffect(() => {
    const t = params.get("token");
    if (t) verify(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthShell title="Verify your" accent="email address" text="Verifying your email keeps your account secure and makes sure you receive editorial notifications.">
      <div className="auth-card-head">
        <h2>Email verification</h2>
        <p className="muted">Paste the verification code from the email.</p>
      </div>
      <ErrorAlert error={error} />
      {done ? (
        <div className="stack">
          <div className="alert alert-success">Your email address is verified.</div>
          <Link to={user ? "/dashboard" : "/login"} className="btn btn-primary btn-block btn-lg">{user ? "Go to dashboard" : "Log in"}</Link>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); verify(token); }} className="stack">
          <IconInput icon="mail" required value={token} onChange={(e) => setToken(e.target.value)} placeholder="Verification code" aria-label="Verification code" autoComplete="one-time-code" />
          <button className="btn btn-primary btn-block btn-lg" disabled={busy || !token.trim()}>{busy ? "Verifying…" : "Verify email"}</button>
          {user && <ResendVerification />}
        </form>
      )}
    </AuthShell>
  );
}

/** "Send a new code" button (logged-in users only). */
export function ResendVerification({ className = "link-btn" }) {
  const [state, setState] = useState(null); // null | "sending" | "sent" | error
  const resend = async () => {
    setState("sending");
    try {
      await authApi.resendEmailVerification();
      setState("sent");
    } catch (err) {
      setState(err);
    }
  };
  return (
    <>
      <button type="button" className={className} onClick={resend} disabled={state === "sending" || state === "sent"}>
        {state === "sent" ? "New code sent ✓" : state === "sending" ? "Sending…" : "Send a new code"}
      </button>
      {state && typeof state === "object" && <ErrorAlert error={state} onClose={() => setState(null)} />}
    </>
  );
}

/** Banner in the app frame while the signed-in user's email is not verified. */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  if (!user || user.is_email_verified !== false) return null;
  return (
    <div className="alert alert-warn verify-banner" role="status">
      <span>
        <strong>Please verify your email address.</strong> We sent a code to {user.email}.
      </span>
      <span className="row wrap">
        <Link to="/verify-email" className="btn btn-small btn-primary">Enter code</Link>
        <ResendVerification className="btn btn-small" />
      </span>
    </div>
  );
}
