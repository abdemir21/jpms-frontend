import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { authApi } from "../api/endpoints";
import { ErrorAlert } from "../components/ui";
import Icon from "../components/icons";
import { AuthShell, IconInput } from "./Login";
import { PasswordChecklist, isStrongPassword } from "../auth/passwordPolicy";

export default function Register() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: "", email: "", password: "", affiliation: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authApi.register({ ...form, affiliation: form.affiliation || null });
      await login(form.email, form.password);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Join the"
      accent="Journal Platform"
      text="Any registered user can submit manuscripts. Editors and reviewers are assigned per journal by a Chief Editor."
    >
      <div className="auth-card-head">
        <h2>Create Your Account</h2>
        <p className="muted">It only takes a minute</p>
      </div>
      <ErrorAlert error={error} />
      <form onSubmit={submit} className="stack">
        <IconInput icon="user" required value={form.full_name} onChange={set("full_name")} placeholder="Full name (e.g. Dr. Jane Doe)" aria-label="Full name" />
        <IconInput icon="mail" type="email" required value={form.email} onChange={set("email")} placeholder="Email" aria-label="Email" autoComplete="email" />
        <IconInput
          icon="lock"
          type={showPw ? "text" : "password"}
          required
          minLength={8}
          maxLength={128}
          value={form.password}
          onChange={set("password")}
          placeholder="Password"
          aria-label="Password"
          autoComplete="new-password"
          trailing={
            <button type="button" className="input-trailing" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide password" : "Show password"}>
              <Icon name={showPw ? "eyeOff" : "eye"} size={18} />
            </button>
          }
        />
        <PasswordChecklist password={form.password} email={form.email} />
        <IconInput icon="book" value={form.affiliation} onChange={set("affiliation")} placeholder="Affiliation (optional)" aria-label="Affiliation" />
        <button className="btn btn-primary btn-block btn-lg" disabled={busy || !isStrongPassword(form.password, form.email)}>
          {busy ? "Creating account…" : "Create Account"}
        </button>
      </form>
      <div className="or-divider"><span>or</span></div>
      <Link to="/login" className="btn btn-outline btn-block btn-lg">
        Login to Existing Account
      </Link>
    </AuthShell>
  );
}
