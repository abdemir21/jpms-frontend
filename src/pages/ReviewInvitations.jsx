import { useState } from "react";
import { Link } from "react-router-dom";
import { reviewsApi } from "../api/endpoints";
import { MyReviewerStats } from "./JournalAnalytics";
import { Empty, ErrorAlert, Loading, Pagination, StatusBadge, formatDate, parseDate, useAsync } from "../components/ui";

const TABS = [
  ["pending", "Pending"],
  ["accepted", "In progress"],
  ["completed", "Completed"],
  ["declined", "Declined"],
  ["cancelled", "Cancelled"],
  ["", "All"],
];

export default function ReviewInvitations() {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const { data, loading, error } = useAsync(() => reviewsApi.myInvitations({ status, page, page_size: 20 }), [status, page]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Review invitations</h1>
          <p className="muted">Manuscripts editors have invited you to review.</p>
        </div>
      </header>
      <MyReviewerStats />
      <nav className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} className={status === k ? "active" : ""} onClick={() => { setStatus(k); setPage(1); }}>{label}</button>
        ))}
      </nav>
      <ErrorAlert error={error} />
      {loading ? (
        <Loading />
      ) : !data ? null /* the request failed: only the error message above is shown */ : data.items.length === 0 ? (
        <Empty>No invitations here.</Empty>
      ) : (
        <div className="card">
          <table className="table">
            <thead><tr><th>Manuscript</th><th>Round</th><th>Status</th><th>Invited</th><th>Due</th><th /></tr></thead>
            <tbody>
              {data.items.map((inv) => {
                const overdue = inv.status === "accepted" && !!inv.due_at && parseDate(inv.due_at) < new Date();
                // A pending invitation can only be accepted while the manuscript is under review (backend rule).
                const closed = inv.status === "pending" && inv.manuscript_status && inv.manuscript_status !== "under_review";
                return (
                  <tr key={inv.id}>
                    <td><Link to={`/reviews/${inv.id}`}>{inv.manuscript_title}</Link></td>
                    <td>{inv.review_round}</td>
                    <td>
                      <StatusBadge status={inv.status} />
                      {closed && <div className="muted small">Manuscript no longer under review</div>}
                    </td>
                    <td>{formatDate(inv.created_at, false)}</td>
                    <td className={overdue ? "text-danger" : ""}>{formatDate(inv.due_at, false)}{overdue && " (overdue)"}</td>
                    <td className="right">
                      <Link to={`/reviews/${inv.id}`} className="btn btn-small">
                        {closed ? "Open" : inv.status === "pending" ? "Respond" : inv.status === "accepted" ? "Write review" : "Open"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pagination page={page} pageSize={20} total={data.total} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
