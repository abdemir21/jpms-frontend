import { useState } from "react";
import { adminEmailLogsApi } from "../api/endpoints";
import { Empty, ErrorAlert, Loading, Pagination, formatDate, useAsync } from "../components/ui";

const STATUSES = [
  ["", "All"],
  ["logged", "Logged"],
  ["sent", "Sent"],
  ["failed", "Failed"],
];
const STATUS_CLASS = { logged: "badge-submitted", sent: "badge-accepted", failed: "badge-rejected" };
const PAGE_SIZE = 20;

/** System Admin: audit log of outgoing emails (logged to the database, or sent via SMTP when configured). */
export default function AdminEmailLogs() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [recipient, setRecipient] = useState("");
  const { data, loading, error } = useAsync(
    () => adminEmailLogsApi.list({ page, page_size: PAGE_SIZE, status: status || undefined, recipient_email: recipient || undefined }),
    [page, status, recipient]
  );

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Email log</h1>
          <p className="muted">Every email the platform produced: notifications, email verification and password reset. Without SMTP settings, emails are only logged here, not delivered.</p>
        </div>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setRecipient(search.trim());
          }}
        >
          <input placeholder="Recipient email…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="btn">Filter</button>
        </form>
      </header>
      <div className="tabs">
        {STATUSES.map(([v, label]) => (
          <button key={label} className={status === v ? "active" : ""} onClick={() => { setStatus(v); setPage(1); }}>{label}</button>
        ))}
      </div>
      <ErrorAlert error={error} />
      {loading ? (
        <Loading />
      ) : !data ? null : data.items.length === 0 ? (
        <Empty>No emails found.</Empty>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>When</th><th>Recipient</th><th>Subject</th><th>Status</th></tr></thead>
            <tbody>
              {data.items.map((l) => (
                <tr key={l.id}>
                  <td className="nowrap">{formatDate(l.created_at)}</td>
                  <td>{l.recipient_email}</td>
                  <td>
                    <details className="email-body">
                      <summary>{l.subject}</summary>
                      <p className="prose small">{l.body}</p>
                    </details>
                    {l.error_message && <div className="text-danger small">{l.error_message}</div>}
                  </td>
                  <td className="nowrap">
                    <span className={`badge ${STATUS_CLASS[l.status] || ""}`}>{l.status}</span>
                    <div className="muted small">{l.provider}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
