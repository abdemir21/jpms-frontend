import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { editorInvitationsApi } from "../api/endpoints";
import { Empty, ErrorAlert, Field, Loading, Modal, Pagination, StatusBadge, SuccessAlert, formatDate, parseDate, useAsync } from "../components/ui";

// [FE] 34: Handling Editor inbox for editor invitations (backend 10b).
// New submissions are offered to a COI-free Handling Editor automatically; the editor sees a read-only
// preview (metadata, technical check, plagiarism) and accepts or declines. The PDF opens after accepting.

const TABS = [
  ["pending", "Pending"],
  ["accepted", "Accepted"],
  ["declined", "Declined"],
  ["expired", "Expired"],
  ["cancelled", "Cancelled"],
  ["", "All"],
];
const PAGE_SIZE = 10;

/** Event so the sidebar badge refreshes right after an answer. */
export const EDITOR_INVITATIONS_CHANGED = "jpms:editor-invitations-changed";

function DeclineModal({ invitation, onDone, onClose }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await editorInvitationsApi.respond(invitation.id, { action: "decline", decline_reason: reason.trim() || null });
      onDone();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Decline editor invitation" onClose={onClose}>
      <form onSubmit={go} className="stack">
        <p className="muted">The manuscript will be offered to the next suitable editor.</p>
        <ErrorAlert error={error} />
        <Field label="Reason (optional)" hint="For example: conflict of interest, outside your expertise, no capacity.">
          <textarea rows={4} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-danger" disabled={busy}>{busy ? "Declining…" : "Decline invitation"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function EditorInvitationCard({ inv, onAccept, onDecline, busy }) {
  const overdue = inv.status === "pending" && parseDate(inv.due_at) < new Date();
  return (
    <section className="card invitation-card">
      <header className="card-header">
        <div className="stack-sm" style={{ gap: 4 }}>
          <strong>{inv.manuscript_title}</strong>
          <span className="muted small">
            {inv.journal_title} · Manuscript #{inv.manuscript_id} · {inv.is_automated ? "Sent automatically" : "Sent by the Chief Editor"} · {formatDate(inv.created_at)}
          </span>
        </div>
        <StatusBadge status={inv.status} />
      </header>
      <div className="card-body stack-sm">
        {inv.abstract && <p className="clamp-2">{inv.abstract}</p>}
        {inv.keywords?.length > 0 && (
          <div className="keyword-list">{inv.keywords.map((k) => <span key={k} className="pill">{k}</span>)}</div>
        )}
        <div className="row wrap small">
          <span className="muted">Manuscript:</span> <StatusBadge status={inv.manuscript_status} />
          <span className="muted">Technical check:</span> {inv.technical_check_status ? <StatusBadge status={inv.technical_check_status} /> : <span className="muted">not run</span>}
          <span className="muted">Plagiarism:</span> {inv.plagiarism_status ? <StatusBadge status={inv.plagiarism_status} /> : <span className="muted">not run</span>}
        </div>
        <div className={`small ${overdue ? "text-danger" : "muted"}`}>
          {inv.status === "pending" ? `Please answer by ${formatDate(inv.due_at)}${overdue ? " (overdue)" : ""}` : inv.responded_at ? `Answered ${formatDate(inv.responded_at)}` : `Due ${formatDate(inv.due_at)}`}
        </div>
        {inv.decline_reason && <div className="small"><span className="muted">Decline reason:</span> {inv.decline_reason}</div>}
        <div className="row wrap">
          <Link to={`/manuscripts/${inv.manuscript_id}`} className="btn btn-small">{inv.status === "accepted" ? "Open manuscript" : "Preview"}</Link>
          {inv.status === "pending" && onAccept && (
            <>
              <button className="btn btn-primary btn-small" disabled={busy} onClick={() => onAccept(inv)}>Accept</button>
              <button className="btn btn-danger-ghost btn-small" disabled={busy} onClick={() => onDecline(inv)}>Decline</button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/** Accept / decline handlers shared by the inbox and the manuscript page banner. */
export function useEditorInvitationAnswer(onChanged) {
  const navigate = useNavigate();
  const [declining, setDeclining] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const announce = () => window.dispatchEvent(new Event(EDITOR_INVITATIONS_CHANGED));
  const accept = async (inv) => {
    setBusy(true);
    setError(null);
    try {
      await editorInvitationsApi.respond(inv.id, { action: "accept" });
      announce();
      navigate(`/manuscripts/${inv.manuscript_id}`, { state: { message: "You are now the Handling Editor of this manuscript." } });
      onChanged?.();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const modal = declining && (
    <DeclineModal
      invitation={declining}
      onDone={() => {
        announce();
        onChanged?.();
      }}
      onClose={() => setDeclining(null)}
    />
  );
  return { accept, decline: setDeclining, busy, error, clearError: () => setError(null), modal };
}

export default function EditorInvitations() {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState(null);
  const { data, loading, error, reload } = useAsync(() => editorInvitationsApi.mine({ status: status || undefined, page, page_size: PAGE_SIZE }), [status, page]);
  const answer = useEditorInvitationAnswer(() => {
    setMessage("Your answer was saved.");
    reload();
  });

  return (
    <div className="page narrow">
      <header className="page-header">
        <div>
          <h1>Editor invitations</h1>
          <p className="muted">Manuscripts you have been invited to handle as Handling Editor. Preview the submission, then accept or decline.</p>
        </div>
      </header>
      <nav className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} className={status === k ? "active" : ""} onClick={() => { setStatus(k); setPage(1); }}>{label}</button>
        ))}
      </nav>
      <SuccessAlert message={message} onClose={() => setMessage(null)} />
      <ErrorAlert error={error || answer.error} onClose={answer.clearError} />
      {loading ? (
        <Loading />
      ) : !data ? null : data.items.length === 0 ? (
        <Empty>{status === "pending" ? "No invitations waiting for your answer." : "No invitations here."}</Empty>
      ) : (
        <div className="stack">
          {data.items.map((inv) => (
            <EditorInvitationCard key={inv.id} inv={inv} onAccept={answer.accept} onDecline={answer.decline} busy={answer.busy} />
          ))}
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />
        </div>
      )}
      {answer.modal}
    </div>
  );
}
