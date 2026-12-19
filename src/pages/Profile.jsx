import { Link } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { orcidApi, usersApi } from "../api/endpoints";
import { Card, ErrorAlert, Field, KeywordInput, SuccessAlert, formatDate } from "../components/ui";

const NUMBER_FIELDS = ["max_active_reviews", "annual_review_quota", "max_active_edits", "annual_edit_quota"];

export default function Profile() {
  const { user, setUser, editorJournals = [], isAdmin } = useAuth();
  const handlesManuscripts = isAdmin || editorJournals.length > 0;
  const [form, setForm] = useState({
    full_name: user.full_name,
    affiliation: user.affiliation || "",
    bio: user.bio || "",
    orcid: user.orcid || "",
    expertise_keywords: user.expertise_keywords,
    is_available: user.is_available ?? true,
    max_active_reviews: user.max_active_reviews,
    annual_review_quota: user.annual_review_quota,
    max_active_edits: user.max_active_edits,
    annual_edit_quota: user.annual_edit_quota,
  });
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [orcid, setOrcid] = useState({ busy: false, result: null, error: null });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const checkOrcid = async () => {
    setOrcid({ busy: true, result: null, error: null });
    try {
      const result = await orcidApi.lookup(form.orcid);
      setForm((f) => ({ ...f, orcid: result.orcid }));
      setOrcid({ busy: false, result, error: null });
    } catch (err) {
      setOrcid({ busy: false, result: null, error: err });
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const payload = {
        ...form,
        affiliation: form.affiliation || null,
        bio: form.bio || null,
        orcid: form.orcid || null,
        ...Object.fromEntries(NUMBER_FIELDS.map((k) => [k, Number(form[k])])),
      };
      // Editing limits only matter for editors; leave them unchanged for everyone else.
      if (!handlesManuscripts) {
        delete payload.max_active_edits;
        delete payload.annual_edit_quota;
      }
      const updated = await usersApi.updateMe(payload);
      setUser(updated);
      setSaved("Profile updated.");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const r = orcid.result;
  return (
    <div className="page narrow">
      <header className="page-header">
        <div>
          <h1>My profile</h1>
          <p className="muted">{user.email}{" "}
            {user.is_email_verified ? <span className="badge badge-accepted">Email verified</span> : user.is_email_verified === false && <Link to="/verify-email" className="badge badge-revision_requested">Email not verified — verify now</Link>}
            {" "}· User ID <strong>#{user.id}</strong> · Member since {formatDate(user.created_at, false)}</p>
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
              <Field label="ORCID" hint="16 characters, e.g. 0000-0002-1825-0097. A full orcid.org link also works.">
                <div className="row">
                  <input className="grow" value={form.orcid} onChange={(e) => { set("orcid")(e); setOrcid({ busy: false, result: null, error: null }); }} placeholder="0000-0000-0000-0000" />
                  <button type="button" className="btn" onClick={checkOrcid} disabled={!form.orcid.trim() || orcid.busy}>{orcid.busy ? "Checking…" : "Check"}</button>
                </div>
              </Field>
            </div>
            <ErrorAlert error={orcid.error} onClose={() => setOrcid({ ...orcid, error: null })} />
            {r && (
              <div className="orcid-result small" role="status">
                <strong>✓ Valid ORCID iD {r.orcid}</strong>
                {r.verified_online ? (
                  <>
                    {(r.name || r.affiliation) && <div>{[r.name, r.affiliation].filter(Boolean).join(" · ")}</div>}
                    {r.affiliation && r.affiliation !== form.affiliation && (
                      <button type="button" className="btn btn-small" onClick={() => setForm({ ...form, affiliation: r.affiliation })}>Use this affiliation</button>
                    )}
                  </>
                ) : (
                  <div className="muted">The number is correct. Looking up the name on orcid.org is turned off on this server.</div>
                )}
                <div><a href={r.profile_url} target="_blank" rel="noreferrer">Open the ORCID profile</a></div>
              </div>
            )}
            <Field label="Bio"><textarea rows={4} value={form.bio} onChange={set("bio")} /></Field>
          </div>
        </Card>
        <Card title="Availability and workload">
          <div className="stack">
            <label className="checkbox">
              <input type="checkbox" checked={form.is_available} onChange={(e) => setForm({ ...form, is_available: e.target.checked })} />
              <span>
                Available for new invitations
                <span className="muted small block">When this is off, you are not invited automatically and editors see a warning before choosing you.</span>
              </span>
            </label>
            <Field label="Expertise keywords" hint="Helps editors match you with manuscripts.">
              <KeywordInput value={form.expertise_keywords} onChange={(expertise_keywords) => setForm({ ...form, expertise_keywords })} />
            </Field>
            <div className="grid-2 tight">
              <Field label="Maximum concurrent reviews" hint="0–50">
                <input type="number" min={0} max={50} value={form.max_active_reviews} onChange={set("max_active_reviews")} />
              </Field>
              <Field label="Reviews per year" hint="1–500">
                <input type="number" min={1} max={500} value={form.annual_review_quota} onChange={set("annual_review_quota")} />
              </Field>
              {handlesManuscripts && (
                <>
                  <Field label="Maximum manuscripts you handle at once" hint="1–200">
                    <input type="number" min={1} max={200} value={form.max_active_edits} onChange={set("max_active_edits")} />
                  </Field>
                  <Field label="Manuscripts you handle per year" hint="1–1000">
                    <input type="number" min={1} max={1000} value={form.annual_edit_quota} onChange={set("annual_edit_quota")} />
                  </Field>
                </>
              )}
            </div>
          </div>
        </Card>
        <div className="row end">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
        </div>
      </form>
    </div>
  );
}
