import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { journalsApi } from "../api/endpoints";
import JournalAdminNav from "../components/JournalAdminNav";
import { ApcInvoiceActions } from "../components/ApcPanel";
import { Card, Empty, ErrorAlert, Loading, Pagination, StatusBadge, SuccessAlert, formatDate, formatMoney, useAsync } from "../components/ui";

const FILTERS = [
  ["", "All"],
  ["pending", "Pending"],
  ["paid", "Paid"],
  ["waived", "Waived"],
  ["refunded", "Refunded"],
];

/** /journal-admin/:journalId/apc: Chief Editor's list of APC invoices ([FE] 53). */
export default function JournalApc() {
  const { journalId } = useParams();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState(null);
  const { data: journal, loading: jl, error: je } = useAsync(() => journalsApi.get(journalId), [journalId]);
  const { data, loading, error, reload } = useAsync(() => journalsApi.apcInvoices(journalId, { status, page, page_size: 20 }), [journalId, status, page]);
  if (jl) return <Loading />;
  if (je) return <ErrorAlert error={je} />;
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="breadcrumbs"><Link to={`/journals/${journal.id}`}>{journal.title}</Link> / APC invoices</div>
          <h1>APC invoices</h1>
          <p className="muted">
            {journal.apc_enabled
              ? `This journal charges ${formatMoney(journal.apc_amount_cents, journal.apc_currency)} per article. Invoices are created when a manuscript is accepted.`
              : "This journal does not charge an APC."}
          </p>
        </div>
      </header>
      <JournalAdminNav journal={journal} />
      <div className="tabs">
        {FILTERS.map(([v, label]) => (
          <button key={label} className={status === v ? "active" : ""} onClick={() => { setStatus(v); setPage(1); }}>{label}</button>
        ))}
      </div>
      <SuccessAlert message={message} onClose={() => setMessage(null)} />
      <ErrorAlert error={error} />
      {loading ? (
        <Loading />
      ) : !data ? null : data.items.length === 0 ? (
        <Card><Empty>No invoices.</Empty></Card>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Invoice</th><th>Manuscript</th><th>Amount</th><th>Status</th><th>Issued</th><th /></tr></thead>
            <tbody>
              {data.items.map((inv) => (
                <tr key={inv.id}>
                  <td><code>{inv.invoice_number}</code></td>
                  <td><Link to={`/manuscripts/${inv.manuscript_id}`}>#{inv.manuscript_id}</Link></td>
                  <td>{formatMoney(inv.amount_cents, inv.currency)}</td>
                  <td>
                    <StatusBadge status={inv.status} />
                    {inv.waiver_requested && inv.status === "pending" && <span className="pill small" title={inv.waiver_request_reason || ""}>Waiver requested</span>}
                  </td>
                  <td className="muted small">{formatDate(inv.created_at, false)}</td>
                  <td className="right">
                    <ApcInvoiceActions invoice={inv} isPayer={false} isChief onChanged={(_, msg) => { setMessage(msg); reload(); }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} pageSize={data.page_size} total={data.total} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
