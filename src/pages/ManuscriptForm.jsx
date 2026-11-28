import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { manuscriptsApi } from "../api/endpoints";
import { Card, ErrorAlert, Field, KeywordInput, Loading } from "../components/ui";

const emptyAuthor = () => ({ full_name: "", email: "", affiliation: "", orcid: "", is_corresponding: false });

/** Create a draft (POST /manuscripts) or edit one (PATCH /manuscripts/{id}, draft only). */
export default function ManuscriptForm() {
  const { manuscriptId } = useParams();
  const editing = !!manuscriptId;
  const [params] = useSearchParams();
  const { user, journals } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    journal_id: params.get("journal") || "",
    title: "",
    abstract: "",
    keywords: [],
    subject_area: "",
  });
  const [authors, setAuthors] = useState([
    { full_name: user.full_name, email: user.email, affiliation: user.affiliation || "", orcid: user.orcid || "", is_corresponding: true, user_id: user.id },
  ]);
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(editing);

  useEffect(() => {
    if (!editing) return;
    manuscriptsApi
      .get(manuscriptId)
      .then((m) => {
        setForm({ journal_id: m.journal_id, title: m.title, abstract: m.abstract, keywords: m.keywords, subject_area: m.subject_area || "" });
        setAuthors(
          m.co_authors.map((a) => ({
            full_name: a.full_name,
            email: a.email,
            affiliation: a.affiliation || "",
            orcid: a.orcid || "",
            is_corresponding: a.is_corresponding,
            user_id: a.user_id || undefined,
          }))
        );
      })
      .catch(setError)
      .finally(() => setLoading(false));
  }, [editing, manuscriptId]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setAuthor = (i, k, v) => setAuthors(authors.map((a, idx) => (idx === i ? { ...a, [k]: v } : k === "is_corresponding" && v ? { ...a, is_corresponding: false } : a)));
  const move = (i, dir) => {
    const next = [...authors];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setAuthors(next);
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const co_authors = authors
      .filter((a) => a.full_name.trim() && a.email.trim())
      .map((a) => ({ ...a, affiliation: a.affiliation || null, orcid: a.orcid || null, user_id: a.user_id || null }));
    const payload = {
      title: form.title,
      abstract: form.abstract,
      keywords: form.keywords,
      subject_area: form.subject_area || null,
      co_authors,
    };
    try {
      let m;
      if (editing) {
        m = await manuscriptsApi.update(manuscriptId, payload);
      } else {
        m = await manuscriptsApi.create({ ...payload, journal_id: Number(form.journal_id) });
        if (file) await manuscriptsApi.uploadVersion(m.id, file);
      }
      navigate(`/manuscripts/${m.id}`);
    } catch (err) {
      setError(err);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading />;

  return (
    <div className="page narrow">
      <header className="page-header">
        <div>
          <div className="breadcrumbs">
            <Link to="/manuscripts">My submissions</Link> / {editing ? `#${manuscriptId} / Edit` : "New"}
          </div>
          <h1>{editing ? "Edit draft" : "New submission"}</h1>
          <p className="muted">
            {editing ? "Drafts can be edited until they are submitted." : "Your manuscript is saved as a draft. You can upload the PDF now or later, then submit it."}
          </p>
        </div>
      </header>
      <ErrorAlert error={error} onClose={() => setError(null)} />

      <form onSubmit={submit} className="stack">
        <Card title="Manuscript details">
          <div className="stack">
            <Field label="Journal">
              <select required value={form.journal_id} onChange={set("journal_id")} disabled={editing}>
                <option value="">Select a journal…</option>
                {journals.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
              </select>
            </Field>
            <Field label="Title">
              <input required maxLength={500} value={form.title} onChange={set("title")} />
            </Field>
            <Field label="Abstract">
              <textarea required rows={7} maxLength={20000} value={form.abstract} onChange={set("abstract")} />
            </Field>
            <div className="grid-2 tight">
              <Field label="Keywords" hint="Press Enter after each keyword">
                <KeywordInput value={form.keywords} onChange={(keywords) => setForm({ ...form, keywords })} />
              </Field>
              <Field label="Subject area (optional)">
                <input value={form.subject_area} onChange={set("subject_area")} placeholder="e.g. Distributed Systems" />
              </Field>
            </div>
          </div>
        </Card>

        <Card
          title="Authors (in order)"
          actions={<button type="button" className="btn btn-ghost" onClick={() => setAuthors([...authors, emptyAuthor()])}>+ Add author</button>}
        >
          <div className="stack">
            {authors.map((a, i) => (
              <div key={i} className="author-row">
                <div className="author-order">
                  <span>{i + 1}</span>
                  <button type="button" className="btn-icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                  <button type="button" className="btn-icon" onClick={() => move(i, 1)} disabled={i === authors.length - 1} aria-label="Move down">↓</button>
                </div>
                <div className="author-fields">
                  <input placeholder="Full name" value={a.full_name} onChange={(e) => setAuthor(i, "full_name", e.target.value)} required />
                  <input placeholder="Email" type="email" value={a.email} onChange={(e) => setAuthor(i, "email", e.target.value)} required />
                  <input placeholder="Affiliation" value={a.affiliation} onChange={(e) => setAuthor(i, "affiliation", e.target.value)} />
                  <input placeholder="ORCID (0000-0000-0000-0000)" value={a.orcid} onChange={(e) => setAuthor(i, "orcid", e.target.value)} />
                  <label className="checkbox">
                    <input type="radio" name="corresponding" checked={a.is_corresponding} onChange={() => setAuthor(i, "is_corresponding", true)} />
                    Corresponding author
                  </label>
                </div>
                <button type="button" className="btn-icon danger" onClick={() => setAuthors(authors.filter((_, idx) => idx !== i))} aria-label="Remove author">×</button>
              </div>
            ))}
          </div>
        </Card>

        {!editing && (
          <Card title="Manuscript PDF (v1)">
            <Field label="PDF file" hint="application/pdf, max 20 MB. You can also upload later from the manuscript page.">
              <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
            </Field>
          </Card>
        )}

        <div className="row end">
          <Link to={editing ? `/manuscripts/${manuscriptId}` : "/manuscripts"} className="btn btn-ghost">Cancel</Link>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Save draft"}</button>
        </div>
      </form>
    </div>
  );
}
