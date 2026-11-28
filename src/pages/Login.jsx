import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ErrorAlert } from "../components/ui";
import Icon from "../components/icons";

const DEMO_ACCOUNTS = [
  ["admin@journal-platform.org", "System Admin"],
  ["chief.cs@journal-platform.org", "Chief Editor · JCS"],
  ["editor.cs@journal-platform.org", "Handling Editor · JCS"],
  ["reviewer1@uni-alpha.edu", "Reviewer"],
  ["author1@uni-delta.edu", "Author"],
];

export function AuthShell({ title, accent, text, children }) {
  return (
    <div className="auth-page">
      <div className="auth-bg" aria-hidden="true">
        <svg viewBox="0 0 800 800" preserveAspectRatio="none">
          <defs>
            <linearGradient id="authGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#3b1a78" />
              <stop offset=".55" stopColor="#7c4ddb" />
              <stop offset="1" stopColor="#d9c8ff" />
            </linearGradient>
          </defs>
          <path d="M260 0H800V800H0C140 700 120 520 210 380 300 240 180 120 260 0z" fill="url(#authGrad)" />
          <path d="M0 800C200 640 420 760 800 600V800z" fill="rgba(255,255,255,.18)" />
        </svg>
      </div>
      <Link to="/" className="auth-brand">
        <Icon name="book" size={26} strokeWidth={1.6} /> Journal Publishing System
      </Link>
      <div className="auth-hero">
        <h1>
          {title}
          <br />
          <span className="accent">{accent}</span>
        </h1>
        <p>{text}</p>
      </div>
      <div className="auth-card">{children}</div>
    </div>
  );
}

export function IconInput({ icon, trailing, ...props }) {
  return (
    <div className="icon-input">
      <Icon name={icon} size={18} />
      <input {...props} />
      {trailing}
    </div>
  );
}

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [forgot, setForgot] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password, remember);
      navigate(location.state?.from?.pathname || "/dashboard", { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Academic" accent="Journal Platform" text="Submit, review, and publish academic articles in a simple and reliable way.">
      <div className="auth-card-head">
        <h2>Login to Your Account</h2>
        <p className="muted">Access the journal publishing system</p>
      </div>
      <ErrorAlert error={error} />
      <form onSubmit={submit} className="stack">
        <IconInput icon="mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" autoComplete="email" aria-label="Email" />
        <IconInput
          icon="lock"
          type={showPw ? "text" : "password"}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          autoComplete="current-password"
          aria-label="Password"
          trailing={
            <button type="button" className="input-trailing" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide password" : "Show password"}>
              <Icon name={showPw ? "eyeOff" : "eye"} size={18} />
            </button>
          }
        />
        <div className="row between">
          <label className="checkbox">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember me
          </label>
          <button type="button" className="link-btn" onClick={() => setForgot((f) => !f)}>
            Forgot password?
          </button>
        </div>
        {forgot && (
          <div className="alert alert-info small">Password reset is not available online yet. Please contact your journal administrator.</div>
        )}
        <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
          {busy ? "Logging in…" : "Login"}
        </button>
      </form>
      <div className="or-divider"><span>or</span></div>
      <Link to="/register" className="btn btn-outline btn-block btn-lg">
        Register an Account
      </Link>
      <details className="demo-box">
        <summary>Demo accounts (password: DemoPassword123!)</summary>
        <div className="demo-list">
          {DEMO_ACCOUNTS.map(([em, label]) => (
            <button
              key={em}
              type="button"
              className="demo-item"
              onClick={() => {
                setEmail(em);
                setPassword("DemoPassword123!");
              }}
            >
              <span>{label}</span>
              <span className="muted small">{em}</span>
            </button>
          ))}
        </div>
      </details>
    </AuthShell>
  );
}
