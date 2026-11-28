import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { usersApi } from "../api/endpoints";
import { Card, ErrorAlert, Field, KeywordInput, SuccessAlert, formatDate } from "../components/ui";

export default function Profile() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    full_name: user.full_name,
    affiliation: user.affiliation || "",
    bio: user.bio || "",
    orcid: user.orcid || "",
    expertise_keywords: user.expertise_keywords,
    max_active_reviews: user.max_active_reviews,
  });
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const updated = await usersApi.updateMe({
        ...form,
        affiliation: form.affiliation || null,
        bio: form.bio || null,
        orcid: form.orcid || null,
        max_active_reviews: Number(form.max_active_reviews),
      });
      setUser(updated);
      setSaved("Profile updated.");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page narrow">
      <header className="page-header">
        <div>
          <h1>My profile</h1>
          <p className="muted">{user.email} · User ID <strong>#{user.id}</strong> · Member since {formatDate(user.created_at, false)}</p>
        </div>
      </header>
      <form onSubmit={save} className="stack">
        <ErrorAlert error={error} />
        <SuccessAlert message={saved} onClose={() => setSaved(null)} />
        <Card title="Personal information">
          <div className="stack">
            <Field label="Full name"><input required value={form.full_name} onChange={set("full_name")} /></Field>
            <div className="grid-2 tight">
              <Field label="Affiliation"><input value={form.affiliation} onChange={set("affiliation")} /></Field>
              <Field label="ORCID"><input value={form.orcid} onChange={set("orcid")} placeholder="0000-0000-0000-0000" /></Field>
            </div>
            <Field label="Bio"><textarea rows={4} value={form.bio} onChange={set("bio")} /></Field>
          </div>
        </Card>
        <Card title="Reviewer preferences">
          <div className="stack">
            <Field label="Expertise keywords" hint="Helps editors match you with manuscripts.">
              <KeywordInput value={form.expertise_keywords} onChange={(expertise_keywords) => setForm({ ...form, expertise_keywords })} />
            </Field>
            <Field label="Maximum concurrent reviews" hint="0–50">
              <input type="number" min={0} max={50} value={form.max_active_reviews} onChange={set("max_active_reviews")} />
            </Field>
          </div>
        </Card>
        <div className="row end">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
        </div>
      </form>
    </div>
  );
}
