import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { adminUsersApi, journalsApi } from "../api/endpoints";
import { ANONYMITY_LABELS, Card, Empty, ErrorAlert, Field, Loading, Pagination, ROLE_LABELS, SuccessAlert, formatDate, useAsync } from "../components/ui";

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
      <div className="grid-2 align-start">
        <WorkflowConfig journalId={journal.id} />
        <Members journalId={journal.id} />
      </div>
    </div>
  );
}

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
      const { anonymity_mode, min_reviewers, require_desk_review, require_plagiarism_check, desk_review_sla_days, review_sla_days, decision_sla_days, revision_sla_days } = form;
      setForm(await journalsApi.updateWorkflow(journalId, { anonymity_mode, min_reviewers, require_desk_review, require_plagiarism_check, desk_review_sla_days, review_sla_days, decision_sla_days, revision_sla_days }));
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
        <div className="row between">
          <span className="muted small">Last updated {formatDate(form.updated_at)}</span>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save policy"}</button>
        </div>
      </form>
    </Card>
  );
}

function Members({ journalId }) {
  const { isAdmin } = useAuth();
  const [page, setPage] = useState(1);
  const [role, setRole] = useState("");
  const [error, setError] = useState(null);
  const { data, loading, error: loadError, reload } = useAsync(() => journalsApi.members(journalId, { page, page_size: 20, role }), [journalId, page, role]);

  const [userId, setUserId] = useState("");
  const [newRole, setNewRole] = useState("reviewer");
  const [userSearch, setUserSearch] = useState("");
  const [userResults, setUserResults] = useState([]);

  const searchUsers = async () => {
    try {
      const res = await adminUsersApi.list({ search: userSearch, page_size: 10, is_active: true });
      setUserResults(res.items);
    } catch (e) {
      setError(e);
    }
  };

  const add = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await journalsApi.addMember(journalId, { user_id: Number(userId), role: newRole });
      setUserId("");
      setUserResults([]);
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
        {isAdmin ? (
          <div className="stack grow">
            <div className="row">
              <input placeholder="Search users by name / email…" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} />
              <button type="button" className="btn" onClick={searchUsers}>Find</button>
            </div>
            {userResults.length > 0 && (
              <select value={userId} onChange={(e) => setUserId(e.target.value)} required>
                <option value="">Select user…</option>
                {userResults.map((u) => <option key={u.id} value={u.id}>{u.full_name} — {u.email}</option>)}
              </select>
            )}
          </div>
        ) : (
          <Field label="User ID" hint="Users can find their ID on their Profile page.">
            <input type="number" min={1} required value={userId} onChange={(e) => setUserId(e.target.value)} />
          </Field>
        )}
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
