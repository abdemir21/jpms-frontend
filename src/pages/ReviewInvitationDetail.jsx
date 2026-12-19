import { Fragment, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { manuscriptsApi, reviewsApi } from "../api/endpoints";
import PdfPreview from "../components/PdfPreview";
import {
  Card,
  ErrorAlert,
  Field,
  Loading,
  Modal,
  RECOMMENDATION_LABELS,
  ScoreInput,
  StatusBadge,
  SuccessAlert,
  formatDate,
  humanize,
  useAsync,
} from "../components/ui";

const CRITERIA = [
  ["originality_score", "Originality", "Novelty of the contribution"],
  ["methodology_score", "Methodology", "Soundness of methods and analysis"],
  ["clarity_score", "Clarity", "Writing, structure and presentation"],
  ["significance_score", "Significance", "Importance to the field"],
];

export default function ReviewInvitationDetail() {
  const { invitationId } = useParams();
  const [message, setMessage] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const { data, loading, error, reload } = useAsync(async () => {
    const inv = await reviewsApi.getInvitation(invitationId);
    let manuscript = null;
    let versions = [];
    let myReview = null;
    if (inv.status === "accepted" || inv.status === "completed") {
      [manuscript, versions] = await Promise.all([manuscriptsApi.get(inv.manuscript_id), manuscriptsApi.versions(inv.manuscript_id)]);
      if (inv.status === "completed") {
        const reviews = await reviewsApi.reviewsFor(inv.manuscript_id).catch(() => []);
        myReview = reviews.find((r) => r.invitation_id === inv.id) || null;
      }
    }
    return { inv, manuscript, versions, myReview };
  }, [invitationId]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  const { inv, manuscript, versions, myReview } = data;

  const accept = async () => {
    setActionError(null);
    try {
      await reviewsApi.accept(inv.id);
      setMessage("Invitation accepted. You can now download the manuscript and submit your review.");
      reload();
    } catch (e) {
      setActionError(e);
    }
  };

  const latest = versions[versions.length - 1];

  return (
    <div className="page narrow">
      <header className="page-header">
        <div>
          <div className="breadcrumbs"><Link to="/reviews">Review invitations</Link> / #{inv.id}</div>
          <h1 className="serif">{inv.manuscript_title}</h1>
          <div className="row wrap">
            <StatusBadge status={inv.status} />
            <span className="muted">Round {inv.review_round}</span>
            <span className="muted">Due {formatDate(inv.due_at, false)}</span>
          </div>
        </div>
      </header>

      <SuccessAlert message={message} onClose={() => setMessage(null)} />
      <ErrorAlert error={actionError} onClose={() => setActionError(null)} />

      {inv.status === "pending" && inv.manuscript_status && inv.manuscript_status !== "under_review" && (
        <Card title="Manuscript no longer under review">
          <p className="muted">
            This manuscript is now <strong>{humanize(inv.manuscript_status)}</strong>, so the invitation can no longer be accepted. No further action is needed.
          </p>
        </Card>
      )}

      {inv.status === "pending" && (!inv.manuscript_status || inv.manuscript_status === "under_review") && (
        <Card title="Respond to invitation">
          <p>You have been invited to review this manuscript. Accepting gives you access to the full text. If you have a conflict of interest or cannot meet the deadline, please decline.</p>
          <div className="row">
            <button className="btn btn-primary" onClick={accept}>Accept invitation</button>
            <button className="btn btn-danger-ghost" onClick={() => setDeclineOpen(true)}>Decline</button>
          </div>
        </Card>
      )}

      {inv.status === "cancelled" && (
        <Card title="Invitation cancelled">
          <p className="muted">The editor cancelled this invitation, so you no longer have access to the manuscript. No further action is needed.</p>
        </Card>
      )}

      {inv.status === "expired" && (
        <Card title="Invitation expired">
          <p className="muted">This invitation expired before it was answered. No further action is needed.</p>
        </Card>
      )}

      {inv.status === "declined" && (
        <Card title="Declined">
          <p className="muted">You declined this invitation on {formatDate(inv.responded_at)}.</p>
          {inv.decline_reason && <p className="prose">“{inv.decline_reason}”</p>}
        </Card>
      )}

      {manuscript && (
        <Card
          title="Manuscript"
          actions={
            latest && (
              <>
                <button className="btn" onClick={() => setPreviewOpen(true)}>Preview PDF</button>
                <button className="btn" onClick={() => manuscriptsApi.download(manuscript.id, latest.version_number, latest.original_filename).catch(setActionError)}>Download PDF v{latest.version_number}</button>
              </>
            )
          }
        >
          <p className="prose">{manuscript.abstract}</p>
          <div className="chips">{manuscript.keywords.map((k) => <span key={k} className="chip chip-static">{k}</span>)}</div>
          {manuscript.co_authors.length === 0 && <p className="muted small">Author identities are hidden (double-anonymous review).</p>}
          {latest?.response_to_reviewers && (
            <details className="version-response">
              <summary>Authors’ response to reviewers (v{latest.version_number})</summary>
              <p className="prose">{latest.response_to_reviewers}</p>
            </details>
          )}
        </Card>
      )}

      {inv.status === "accepted" && <ReviewForm invitationId={inv.id} onDone={() => { setMessage("Thank you — your review has been submitted."); reload(); }} />}

      {inv.status === "completed" && myReview && (
        <Card title="Your submitted review">
          <dl className="dl">
            {CRITERIA.map(([k, label]) => (
              <Fragment key={k}><dt>{label}</dt><dd>{myReview[k]} / 5</dd></Fragment>
            ))}
            <dt>Recommendation</dt><dd>{RECOMMENDATION_LABELS[myReview.recommendation]}</dd>
          </dl>
          <h4>Comments to author</h4>
          <p className="prose">{myReview.comments_to_author}</p>
          {myReview.confidential_comments_to_editor && (
            <div className="confidential"><h4>Confidential comments to editor</h4><p className="prose">{myReview.confidential_comments_to_editor}</p></div>
          )}
        </Card>
      )}

      {previewOpen && latest && <PdfPreview title={`PDF v${latest.version_number}`} load={() => manuscriptsApi.versionBlob(manuscript.id, latest.version_number)} onClose={() => setPreviewOpen(false)} />}

      {declineOpen && <DeclineModal invitationId={inv.id} onClose={() => setDeclineOpen(false)} onDone={() => { setMessage("Invitation declined."); reload(); }} />}
    </div>
  );
}

function DeclineModal({ invitationId, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const go = async (e) => {
    e.preventDefault();
    try {
      await reviewsApi.decline(invitationId, reason.trim() || null);
      onDone();
      onClose();
    } catch (err) {
      setError(err);
    }
  };
  return (
    <Modal title="Decline invitation" onClose={onClose}>
      <form onSubmit={go} className="stack">
        <ErrorAlert error={error} />
        <Field label="Reason (optional)">
          <textarea rows={4} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. conflict of interest, unavailable" />
        </Field>
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-danger">Decline</button>
        </div>
      </form>
    </Modal>
  );
}

function ReviewForm({ invitationId, onDone }) {
  const [form, setForm] = useState({
    originality_score: 0,
    methodology_score: 0,
    clarity_score: 0,
    significance_score: 0,
    recommendation: "",
    comments_to_author: "",
    confidential_comments_to_editor: "",
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const ready = CRITERIA.every(([k]) => form[k] > 0) && form.recommendation && form.comments_to_author.trim();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await reviewsApi.submitReview(invitationId, {
        ...form,
        confidential_comments_to_editor: form.confidential_comments_to_editor.trim() || null,
      });
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Submit your review">
      <form onSubmit={submit} className="stack">
        <ErrorAlert error={error} />
        <div className="criteria">
          {CRITERIA.map(([k, label, hint]) => (
            <div key={k} className="criterion">
              <div>
                <strong>{label}</strong>
                <div className="muted small">{hint}</div>
              </div>
              <ScoreInput label={label} value={form[k]} onChange={(v) => setForm((f) => ({ ...f, [k]: v }))} />
            </div>
          ))}
        </div>
        <Field label="Recommendation">
          <div className="decision-options">
            {Object.entries(RECOMMENDATION_LABELS).map(([k, label]) => (
              <label key={k} className={`decision-option ${form.recommendation === k ? "active" : ""} opt-${k}`}>
                <input type="radio" name="rec" checked={form.recommendation === k} onChange={() => setForm({ ...form, recommendation: k })} />
                {label}
              </label>
            ))}
          </div>
        </Field>
        <Field label="Comments to author" hint="Shared with the authors (your identity follows the journal's anonymity policy).">
          <textarea rows={8} required value={form.comments_to_author} onChange={(e) => setForm({ ...form, comments_to_author: e.target.value })} />
        </Field>
        <Field label="Confidential comments to editor (optional)" hint="Never shown to authors or other reviewers.">
          <textarea rows={4} value={form.confidential_comments_to_editor} onChange={(e) => setForm({ ...form, confidential_comments_to_editor: e.target.value })} />
        </Field>
        <div className="row end">
          <button className="btn btn-primary" disabled={busy || !ready}>{busy ? "Submitting…" : "Submit review"}</button>
        </div>
      </form>
    </Card>
  );
}
