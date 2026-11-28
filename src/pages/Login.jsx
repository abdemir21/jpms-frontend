import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ErrorAlert, Field } from "../components/ui";

const DEMO_ACCOUNTS = [
  ["admin@journal-platform.org", "System Admin"],
  ["chief.cs@journal-platform.org", "Chief Editor · JCS"],
  ["editor.cs@journal-platform.org", "Handling Editor · JCS"],
  ["reviewer1@uni-alpha.edu", "Reviewer"],
  ["author1@uni-delta.edu", "Author"],
];

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div className="brand-mark large">J</div>
        <h1>Journal Publishing Management System</h1>
        <p>Submit manuscripts, manage peer review and editorial decisions across multiple scholarly journals.</p>
      </div>
      <div className="auth-card">
        <h2>Sign in</h2>
        <ErrorAlert error={error} />
        <form onSubmit={submit} className="stack">
          <Field label="Email">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </Field>
          <Field label="Password">
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </Field>
          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="muted center">
          No account? <Link to="/register">Create one</Link>
        </p>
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
      </div>
    </div>
  );
}
