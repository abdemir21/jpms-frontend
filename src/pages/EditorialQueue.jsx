import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { journalsApi } from "../api/endpoints";
import WorkflowDelays from "../components/WorkflowDelays";
import { Empty, ErrorAlert, Loading, Pagination, STATUS_LABELS, StatusBadge, formatDate, parseDate, useAsync } from "../components/ui";

const QUEUE_STATUSES = ["submitted", "desk_review", "under_review", "revision_requested", "accepted", "production", "published", "rejected", "withdrawn"];

function daysSince(iso) {
  const d = parseDate(iso);
  return d ? Math.floor((Date.now() - d.getTime()) / 86400000) : 0;
}

export default function EditorialQueue() {
  const { journalId } = useParams();
  const { roleIn, isChiefOf } = useAuth();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [unassignedOnly, setUnassignedOnly] = useState(false);

  const { data, loading, error, reload } = useAsync(async () => {
    const [journal, queue] = await Promise.all([
      journalsApi.get(journalId),
      // unassigned_only is filtered by the backend, so paging and the total stay correct.
      journalsApi.manuscripts(journalId, { page, page_size: 20, status, ...(unassignedOnly ? { unassigned_only: true } : {}) }),
    ]);
    return { journal, queue };
  }, [journalId, page, status, unassignedOnly]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  const { journal, queue } = data;
  const wf = journal.workflow_config;
  const slaFor = (s) => ({ submitted: wf.desk_review_sla_days, desk_review: wf.desk_review_sla_days, under_review: wf.review_sla_days, revision_requested: wf.revision_sla_days }[s]);
  const items = queue.items;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="breadcrumbs"><Link to={`/journals/${journal.id}`}>{journal.title}</Link> / Editorial queue</div>
          <h1>Editorial queue</h1>
          <p className="muted">
            {isChiefOf(journal.id) ? "All submitted manuscripts in this journal." : "Manuscripts assigned to you as handling editor."} · Role: {roleIn(journal.id) === "chief_editor" ? "Chief Editor" : "Handling Editor"}
          </p>
        </div>
        <div className="row wrap">
          <Link className="btn" to={`/journal-admin/${journal.id}/issues`}>Volumes & issues</Link>
          <Link className="btn" to={`/journal-admin/${journal.id}/reviewers`}>Reviewer statistics</Link>
          {isChiefOf(journal.id) && <Link className="btn" to={`/journal-admin/${journal.id}/analytics`}>Analytics</Link>}
        </div>
      </header>

      <WorkflowDelays journalId={journal.id} isChief={isChiefOf(journal.id)} onSweep={reload} />

      <div className="filters">
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {QUEUE_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        {isChiefOf(journal.id) && (
          <label className="checkbox">
            <input type="checkbox" checked={unassignedOnly} onChange={(e) => { setUnassignedOnly(e.target.checked); setPage(1); }} /> Unassigned only
          </label>
        )}
      </div>

      {items.length === 0 ? (
        <Empty>No manuscripts in this queue.</Empty>
      ) : (
        <div className="card">
          <table className="table">
            <thead>
              <tr><th>#</th><th>Title</th><th>Status</th><th>Round</th><th>Editor</th><th>Submitted</th><th>Days in stage</th></tr>
            </thead>
            <tbody>
              {items.map((m) => {
                const days = daysSince(m.stage_entered_at);
                const sla = slaFor(m.status);
                const late = sla && days > sla;
                return (
                  <tr key={m.id}>
                    <td className="muted">{m.id}</td>
                    <td><Link to={`/manuscripts/${m.id}`}>{m.title}</Link></td>
                    <td><StatusBadge status={m.status} /></td>
                    <td>{m.current_review_round || "—"}</td>
                    <td>{m.assigned_editor_id ? m.assigned_editor_name || `User #${m.assigned_editor_id}` : <span className="text-warn">Unassigned</span>}</td>
                    <td>{formatDate(m.submitted_at, false)}</td>
                    <td className={late ? "text-danger" : ""}>{days}{sla ? ` / ${sla}` : ""}{late && " ⚠"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pagination page={page} pageSize={20} total={queue.total} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
