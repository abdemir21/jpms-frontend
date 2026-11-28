import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { authApi } from "../api/endpoints";
import { ErrorAlert, Field } from "../components/ui";

export default function Register() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: "", email: "", password: "", affiliation: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authApi.register({ ...form, affiliation: form.affiliation || null });
      await login(form.email, form.password);
      navigate("/", { replace: true });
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
        <h1>Create your account</h1>
        <p>Any registered user can submit manuscripts. Editors and reviewers are assigned per journal by a Chief Editor.</p>
      </div>
      <div className="auth-card">
        <h2>Register</h2>
        <ErrorAlert error={error} />
        <form onSubmit={submit} className="stack">
          <Field label="Full name">
            <input required value={form.full_name} onChange={set("full_name")} placeholder="Dr. Jane Doe" />
          </Field>
          <Field label="Email">
            <input type="email" required value={form.email} onChange={set("email")} />
          </Field>
          <Field label="Password" hint="At least 8 characters">
            <input type="password" required minLength={8} value={form.password} onChange={set("password")} />
          </Field>
          <Field label="Affiliation (optional)">
            <input value={form.affiliation} onChange={set("affiliation")} placeholder="University / Institution" />
          </Field>
          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? "Creating account…" : "Create account"}
          </button>
        </form>
        <p className="muted center">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
