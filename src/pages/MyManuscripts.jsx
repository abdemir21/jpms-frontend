import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { manuscriptsApi } from "../api/endpoints";
import { Empty, ErrorAlert, Loading, Pagination, STATUS_LABELS, StatusBadge, formatDate, useAsync } from "../components/ui";

const MANUSCRIPT_STATUSES = ["draft", "submitted", "desk_review", "under_review", "revision_requested", "accepted", "production", "published", "rejected", "withdrawn"];

export default function MyManuscripts() {
  const { journals, user } = useAuth();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [journalId, setJournalId] = useState("");
  const { data, loading, error } = useAsync(
    () => manuscriptsApi.mine({ page, page_size: 20, status, journal_id: journalId }),
    [page, status, journalId]
  );
  const journalName = (id) => journals.find((j) => j.id === id)?.title || `Journal #${id}`;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>My submissions</h1>
          <p className="muted">Manuscripts you submitted, and manuscripts that list you as a co-author (read-only).</p>
        </div>
        <Link to="/manuscripts/new" className="btn btn-primary">+ New submission</Link>
      </header>

      <div className="filters">
        <select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
          <option value="">All statuses</option>
          {MANUSCRIPT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <select value={journalId} onChange={(e) => { setPage(1); setJournalId(e.target.value); }}>
          <option value="">All journals</option>
          {journals.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
        </select>
      </div>

      <ErrorAlert error={error} />
      {loading ? (
        <Loading />
      ) : !data ? null /* the request failed: only the error message above is shown */ : data.items.length === 0 ? (
        <Empty>No manuscripts match. <Link to="/manuscripts/new">Start a new submission</Link>.</Empty>
      ) : (
        <div className="card">
          <table className="table">
            <thead>
              <tr><th>#</th><th>Title</th><th>Journal</th><th>Status</th><th>Version</th><th>Round</th><th>Updated</th></tr>
            </thead>
            <tbody>
              {data.items.map((m) => (
                <tr key={m.id}>
                  <td className="muted">{m.id}</td>
                  <td>
                    <Link to={`/manuscripts/${m.id}`}>{m.title}</Link>
                    {m.submitter_id !== user.id && <span className="pill small" title="You are listed as a co-author">Co-author</span>}
                  </td>
                  <td>{journalName(m.journal_id)}</td>
                  <td><StatusBadge status={m.status} /></td>
                  <td>{m.current_version_number ? `v${m.current_version_number}` : "—"}</td>
                  <td>{m.current_review_round || "—"}</td>
                  <td>{formatDate(m.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} pageSize={20} total={data.total} onChange={setPage} />
        </div>
      )}
    </div>
  );
}

export { MANUSCRIPT_STATUSES };
