import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { adminJournalsApi, fetchAll, journalsApi } from "../api/endpoints";
import { ErrorAlert, Field, KeywordInput, Loading, Modal, SuccessAlert, useAsync } from "../components/ui";

const FILTERS = [
  ["", "All"],
  ["true", "Active"],
  ["false", "Inactive"],
];

const blank = {
  title: "",
  slug: "",
  issn: "",
  description: "",
  scope_keywords: [],
  publisher_name: "",
  doi_prefix: "10.9999",
  apc_enabled: false,
  apc_amount_cents: 0,
  apc_currency: "USD",
};

export default function AdminJournals() {
  const { refreshSession } = useAuth();
  const [editing, setEditing] = useState(null); // null | "new" | journal
  const [filter, setFilter] = useState("");
  const [actionError, setActionError] = useState(null);
  const [message, setMessage] = useState(null);
  // GET /admin/journals includes inactive journals (the public GET /journals does not).
  const { data, loading, error, reload } = useAsync(() => fetchAll(adminJournalsApi.list, filter ? { is_active: filter } : {}), [filter]);

  const done = () => {
    setEditing(null);
    reload();
    refreshSession();
  };

  const setActive = async (j, is_active) => {
    if (!is_active && !window.confirm(`Deactivate ${j.title}? It will disappear from the public journal directory.`)) return;
    setActionError(null);
    setMessage(null);
    try {
      await journalsApi.update(j.id, { is_active });
      setMessage(`${j.title} is now ${is_active ? "active" : "inactive"}.`);
      done();
    } catch (e) {
      setActionError(e);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Manage journals</h1>
          <p className="muted">Create journals and edit their metadata. Deactivated journals are hidden from the public directory.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing("new")}>+ New journal</button>
      </header>
      <div className="tabs">
        {FILTERS.map(([v, label]) => (
          <button key={label} className={filter === v ? "active" : ""} onClick={() => setFilter(v)}>{label}</button>
        ))}
      </div>
      <SuccessAlert message={message} onClose={() => setMessage(null)} />
      <ErrorAlert error={error || actionError} onClose={() => setActionError(null)} />
      {loading ? (
        <Loading />
      ) : !data ? null /* the request failed: only the error message above is shown */ : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>ID</th><th>Title</th><th>Slug</th><th>ISSN</th><th>APC</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.length === 0 && (
                <tr><td colSpan={7} className="muted center">No {filter === "false" ? "inactive" : filter === "true" ? "active" : ""} journals.</td></tr>
              )}
              {data.map((j) => (
                <tr key={j.id}>
                  <td className="muted">{j.id}</td>
                  <td><Link to={`/journals/${j.id}`}>{j.title}</Link></td>
                  <td><code>{j.slug}</code></td>
                  <td>{j.issn || "—"}</td>
                  <td>{j.apc_enabled ? `${(j.apc_amount_cents / 100).toFixed(2)} ${j.apc_currency}` : "—"}</td>
                  <td><span className={`badge ${j.is_active ? "badge-accepted" : "badge-withdrawn"}`}>{j.is_active ? "Active" : "Inactive"}</span></td>
                  <td className="right row end">
                    {j.is_active ? (
                      <button className="btn btn-small btn-danger-ghost" onClick={() => setActive(j, false)}>Deactivate</button>
                    ) : (
                      <button className="btn btn-small btn-primary" onClick={() => setActive(j, true)}>Reactivate</button>
                    )}
                    <Link className="btn btn-small" to={`/journal-admin/${j.id}`}>Workflow & team</Link>
                    <button className="btn btn-small" onClick={() => setEditing(j)}>Edit</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <JournalModal journal={editing === "new" ? null : editing} onClose={() => setEditing(null)} onDone={done} />}
    </div>
  );
}

function JournalModal({ journal, onClose, onDone }) {
  const [form, setForm] = useState(
    journal
      ? {
          title: journal.title,
          slug: journal.slug,
          issn: journal.issn || "",
          description: journal.description || "",
          scope_keywords: journal.scope_keywords,
          publisher_name: journal.publisher_name || "",
          doi_prefix: journal.doi_prefix,
          apc_enabled: journal.apc_enabled,
          apc_amount_cents: journal.apc_amount_cents,
          apc_currency: journal.apc_currency,
          is_active: journal.is_active,
        }
      : blank
  );
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const payload = {
      ...form,
      issn: form.issn || null,
      description: form.description || null,
      publisher_name: form.publisher_name || null,
      apc_amount_cents: Number(form.apc_amount_cents) || 0,
    };
    try {
      if (journal) await journalsApi.update(journal.id, payload);
      else await journalsApi.create(payload);
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={journal ? `Edit ${journal.title}` : "New journal"} onClose={onClose}>
      <form onSubmit={save} className="stack">
        <ErrorAlert error={error} />
        <Field label="Title"><input required value={form.title} onChange={set("title")} /></Field>
        <div className="grid-2 tight">
          <Field label="Slug" hint="lowercase-with-hyphens"><input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.slug} onChange={set("slug")} /></Field>
          <Field label="ISSN"><input value={form.issn} onChange={set("issn")} placeholder="1234-5678" /></Field>
          <Field label="Publisher"><input value={form.publisher_name} onChange={set("publisher_name")} /></Field>
          <Field label="DOI prefix"><input required value={form.doi_prefix} onChange={set("doi_prefix")} /></Field>
        </div>
        <Field label="Description"><textarea rows={4} value={form.description} onChange={set("description")} /></Field>
        <Field label="Scope keywords"><KeywordInput value={form.scope_keywords} onChange={(scope_keywords) => setForm({ ...form, scope_keywords })} /></Field>
        <label className="checkbox"><input type="checkbox" checked={form.apc_enabled} onChange={(e) => setForm({ ...form, apc_enabled: e.target.checked })} /> Article processing charge (APC)</label>
        {form.apc_enabled && (
          <div className="grid-2 tight">
            <Field label="Amount"><input type="number" min={0} step="0.01" value={form.apc_amount_cents / 100} onChange={(e) => setForm({ ...form, apc_amount_cents: Math.round(Number(e.target.value) * 100) })} /></Field>
            <Field label="Currency"><input maxLength={3} value={form.apc_currency} onChange={(e) => setForm({ ...form, apc_currency: e.target.value.toUpperCase() })} /></Field>
          </div>
        )}
        {journal && (
          <label className="checkbox"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Journal is active (accepting submissions)</label>
        )}
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}
