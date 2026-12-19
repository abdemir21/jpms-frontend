import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { journalsApi, usersApi } from "../api/endpoints";
import JournalAdminNav from "../components/JournalAdminNav";
import { ANONYMITY_LABELS, Card, Empty, ErrorAlert, Field, Loading, Modal, Pagination, ROLE_LABELS, SuccessAlert, formatDate, useAsync } from "../components/ui";

/** Chief Editor / System Admin: workflow config + per-journal role assignments. */
export default function JournalAdmin() {
  const { journalId } = useParams();
  const { data: journal, loading, error } = useAsync(() => journalsApi.get(journalId), [journalId]);
  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="breadcrumbs"><Link to={`/journals/${journal.id}`}>{journal.title}</Link> / Settings</div>
          <h1>Journal settings</h1>
          <p className="muted">Workflow policy and editorial team for {journal.title}.</p>
        </div>
      </header>
      <JournalAdminNav journal={journal} />
      <div className="grid-2 align-start">
        <WorkflowConfig journalId={journal.id} />
        <Members journalId={journal.id} />
        <EmailTemplates journalId={journal.id} />
      </div>
    </div>
  );
}

// Fields sent with PATCH /journals/{id}/workflow-config (the response also has id, journal_id and timestamps).
const WORKFLOW_FIELDS = [
  "anonymity_mode", "min_reviewers", "require_desk_review", "require_plagiarism_check", "require_technical_check_pass",
  "auto_assign_editor", "auto_invite_reviewers", "auto_run_plagiarism_on_submit",
  "desk_review_sla_days", "review_sla_days", "decision_sla_days", "revision_sla_days",
  "editor_invitation_sla_days", "reviewer_invitation_response_days",
];

const AUTOMATION_OPTIONS = [
  ["auto_assign_editor", "Invite a Handling Editor automatically", "When a manuscript is submitted, the best-matching available editor without a conflict of interest is invited."],
  ["auto_invite_reviewers", "Invite reviewers automatically", "When a manuscript is sent to peer review, the best-matching reviewers are invited (up to the minimum number of reviews)."],
  ["auto_run_plagiarism_on_submit", "Run the plagiarism check on submission", "A report is created for every submitted PDF version."],
  ["require_technical_check_pass", "Require a passed technical check before peer review", "Only the Chief Editor can send a manuscript that failed the check to review, with a documented reason."],
];

function WorkflowConfig({ journalId }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    journalsApi.getWorkflow(journalId).then(setForm).catch(setError);
  }, [journalId]);
  if (!form) return <Card title="Workflow policy">{error ? <ErrorAlert error={error} /> : <Loading />}</Card>;

  const num = (k) => (e) => setForm({ ...form, [k]: Number(e.target.value) });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      setForm(await journalsApi.updateWorkflow(journalId, Object.fromEntries(WORKFLOW_FIELDS.map((k) => [k, form[k]]))));
      setSaved("Workflow policy saved.");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Workflow policy">
      <form onSubmit={save} className="stack">
        <ErrorAlert error={error} />
        <SuccessAlert message={saved} onClose={() => setSaved(null)} />
        <Field label="Peer review model">
          <select value={form.anonymity_mode} onChange={(e) => setForm({ ...form, anonymity_mode: e.target.value })}>
            {Object.entries(ANONYMITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Minimum completed reviews to accept" hint="1–20 (quality gate)">
          <input type="number" min={1} max={20} value={form.min_reviewers} onChange={num("min_reviewers")} />
        </Field>
        <label className="checkbox"><input type="checkbox" checked={form.require_desk_review} onChange={(e) => setForm({ ...form, require_desk_review: e.target.checked })} /> Require desk review before peer review</label>
        <label className="checkbox"><input type="checkbox" checked={form.require_plagiarism_check} onChange={(e) => setForm({ ...form, require_plagiarism_check: e.target.checked })} /> Require plagiarism check</label>
        <div className="grid-2 tight">
          <Field label="Desk review SLA (days)"><input type="number" min={1} max={365} value={form.desk_review_sla_days} onChange={num("desk_review_sla_days")} /></Field>
          <Field label="Review SLA (days)"><input type="number" min={1} max={365} value={form.review_sla_days} onChange={num("review_sla_days")} /></Field>
          <Field label="Decision SLA (days)"><input type="number" min={1} max={365} value={form.decision_sla_days} onChange={num("decision_sla_days")} /></Field>
          <Field label="Revision SLA (days)"><input type="number" min={1} max={365} value={form.revision_sla_days} onChange={num("revision_sla_days")} /></Field>
        </div>
        <h4>Automation</h4>
        {AUTOMATION_OPTIONS.map(([k, label, hint]) => (
          <label key={k} className="checkbox">
            <input type="checkbox" checked={!!form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.checked })} />
            <span>
              {label}
              <span className="muted small block">{hint}</span>
            </span>
          </label>
        ))}
        <div className="grid-2 tight">
          <Field label="Editor invitation deadline (days)" hint="Then the next editor is invited"><input type="number" min={1} max={365} value={form.editor_invitation_sla_days} onChange={num("editor_invitation_sla_days")} /></Field>
          <Field label="Reviewer response deadline (days)" hint="Then the invitation expires"><input type="number" min={1} max={365} value={form.reviewer_invitation_response_days} onChange={num("reviewer_invitation_response_days")} /></Field>
        </div>
        <div className="row between">
          <span className="muted small">Last updated {formatDate(form.updated_at)}</span>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save policy"}</button>
        </div>
      </form>
    </Card>
  );
}

function Members({ journalId }) {
  const [page, setPage] = useState(1);
  const [role, setRole] = useState("");
  const [error, setError] = useState(null);
  const { data, loading, error: loadError, reload } = useAsync(() => journalsApi.members(journalId, { page, page_size: 20, role }), [journalId, page, role]);

  const [selected, setSelected] = useState(null);
  const [newRole, setNewRole] = useState("reviewer");
  const userId = selected?.id || "";

  const add = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await journalsApi.addMember(journalId, { user_id: Number(userId), role: newRole });
      setSelected(null);
      reload();
    } catch (err) {
      setError(err);
    }
  };
  const remove = async (m) => {
    if (!window.confirm(`Revoke ${ROLE_LABELS[m.role]} role from ${m.user.full_name}?`)) return;
    setError(null);
    try {
      await journalsApi.removeMember(journalId, m.id);
      reload();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <Card title="Editorial team & reviewers">
      <ErrorAlert error={error || loadError} onClose={() => setError(null)} />
      <form onSubmit={add} className="add-member">
        <UserPicker selected={selected} onSelect={setSelected} />
        <select value={newRole} onChange={(e) => setNewRole(e.target.value)}>
          {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn btn-primary" disabled={!userId}>Assign role</button>
      </form>

      <div className="filters">
        <select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
          <option value="">All roles</option>
          {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      {loading ? (
        <Loading />
      ) : data?.items.length === 0 ? (
        <Empty>No members.</Empty>
      ) : (
        data && (
          <>
            <table className="table">
              <thead><tr><th>User</th><th>Role</th><th>Since</th><th /></tr></thead>
              <tbody>
                {data.items.map((m) => (
                  <tr key={m.id}>
                    <td>{m.user.full_name} <span className="muted small">#{m.user_id}</span><div className="muted small">{m.user.email}</div></td>
                    <td><span className={`pill role-${m.role}`}>{ROLE_LABELS[m.role]}</span></td>
                    <td>{formatDate(m.created_at, false)}</td>
                    <td className="right"><button className="btn btn-small btn-danger-ghost" onClick={() => remove(m)}>Revoke</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination page={page} pageSize={20} total={data.total} onChange={setPage} />
          </>
        )
      )}
    </Card>
  );
}

/** Search active users by name, email or affiliation (GET /users/search, at least 2 characters). */
const SEARCH_PAGE_SIZE = 8;

function UserPicker({ selected, onSelect }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults(null);
      return undefined;
    }
    // Small delay so we don't send a request on every keystroke.
    const t = setTimeout(() => {
      usersApi
        .search({ q: term, page: 1, page_size: SEARCH_PAGE_SIZE })
        .then((r) => {
          setResults(r.items);
          setTotal(r.total);
          setPage(1);
          setError(null);
        })
        .catch(setError);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  // Paged results: "Show more" appends the next page of the same search.
  const showMore = async () => {
    setLoadingMore(true);
    try {
      const r = await usersApi.search({ q: q.trim(), page: page + 1, page_size: SEARCH_PAGE_SIZE });
      setResults((prev) => [...prev, ...r.items]);
      setTotal(r.total);
      setPage(page + 1);
    } catch (e) {
      setError(e);
    } finally {
      setLoadingMore(false);
    }
  };

  if (selected) {
    return (
      <div className="picked-user grow">
        <div>
          <strong>{selected.full_name}</strong>
          <div className="muted small">{[selected.email, selected.affiliation].filter(Boolean).join(" · ")}</div>
        </div>
        <button type="button" className="btn-icon" onClick={() => onSelect(null)} aria-label="Choose another user">×</button>
      </div>
    );
  }
  return (
    <div className="user-picker grow">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search users by name, email or affiliation…" aria-label="Search users" />
      {error && <div className="field-hint text-danger">{error.message}</div>}
      {q.trim().length > 0 && q.trim().length < 2 && <div className="field-hint">Type at least 2 characters.</div>}
      {results && (
        <ul className="user-results">
          {results.length === 0 ? (
            <li className="muted small">No active users match “{q.trim()}”.</li>
          ) : (
            results.map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => onSelect(u)}>
                  <strong>{u.full_name}</strong>
                  <span className="muted small">{[u.email, u.affiliation].filter(Boolean).join(" · ")}</span>
                </button>
              </li>
            ))
          )}
          {results.length > 0 && results.length < total && (
            <li className="user-results-more">
              <button type="button" className="link-btn small" onClick={showMore} disabled={loadingMore}>
                {loadingMore ? "Loading…" : `Show more (${results.length} of ${total})`}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

const EVENT_LABELS = {
  manuscript_submitted: "Manuscript submitted",
  editor_assigned: "Editor assigned",
  desk_rejected: "Desk rejected",
  reviewer_invited: "Reviewer invited",
  invitation_responded: "Invitation answered",
  invitation_cancelled: "Invitation cancelled",
  review_submitted: "Review submitted",
  decision_issued: "Decision issued",
  revision_submitted: "Revision submitted",
  manuscript_withdrawn: "Manuscript withdrawn",
  // Sprint 3 automation events (editor invitations, plagiarism alerts, reminders) and the Sprint 4 publication email.
  editor_invited: "Editor invited",
  plagiarism_flagged: "Plagiarism flagged",
  reviews_quorum_reached: "Required reviews completed",
  editor_reminder: "Editor reminder",
  reviewer_reminder: "Reviewer reminder",
  author_revision_reminder: "Revision reminder to author",
  manuscript_published: "Manuscript published",
};
const eventLabel = (e) => EVENT_LABELS[e] || e.replace(/_/g, " ");

/** Chief Editor / System Admin: per-journal email templates sent with notifications. */
function EmailTemplates({ journalId }) {
  const [editing, setEditing] = useState(null);
  const { data, loading, error, reload } = useAsync(() => journalsApi.emailTemplates(journalId), [journalId]);
  return (
    <Card title="Email templates" className="span-2">
      <p className="muted small">Emails sent to authors, editors and reviewers when workflow events happen. Edit a template to customize it for this journal.</p>
      <ErrorAlert error={error} />
      {loading ? (
        <Loading />
      ) : !data ? null : data.length === 0 ? (
        <Empty>No templates available.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Event</th><th>Subject</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.map((t) => (
                <tr key={t.event_type}>
                  <td className="nowrap">{eventLabel(t.event_type)}</td>
                  <td>{t.subject_template}</td>
                  <td className="nowrap">
                    <span className={`pill small ${t.is_active ? "" : "role-author"}`}>{t.is_active ? "Active" : "Off"}</span>
                    {t.customized && <span className="pill small">Customized</span>}
                  </td>
                  <td className="right"><button className="btn btn-small" onClick={() => setEditing(t)}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <TemplateModal
          journalId={journalId}
          template={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </Card>
  );
}

function TemplateModal({ journalId, template, onClose, onDone }) {
  const [form, setForm] = useState({ subject_template: template.subject_template, body_template: template.body_template, is_active: template.is_active });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await journalsApi.updateEmailTemplate(journalId, template.event_type, form);
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`Email template: ${eventLabel(template.event_type)}`} onClose={onClose}>
      <form onSubmit={save} className="stack">
        <ErrorAlert error={error} />
        <Field label="Subject"><input required value={form.subject_template} onChange={(e) => setForm({ ...form, subject_template: e.target.value })} /></Field>
        <Field label="Body"><textarea required rows={8} value={form.body_template} onChange={(e) => setForm({ ...form, body_template: e.target.value })} /></Field>
        {template.available_placeholders.length > 0 && (
          <div className="field-hint">
            Placeholders: {template.available_placeholders.map((p) => <code key={p}>{`{${p}}`}</code>).reduce((a, b) => [a, " ", b])}
          </div>
        )}
        <label className="checkbox"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Send this email</label>
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save template"}</button>
        </div>
      </form>
    </Modal>
  );
}
