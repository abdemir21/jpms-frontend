import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { decisionsApi, fetchAll, journalsApi, manuscriptsApi, plagiarismApi, reviewsApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { ErrorAlert, Field, Modal, RECOMMENDATION_LABELS, ROLE_LABELS } from "./ui";
import { isManuscriptAuthor, reviewerConflict } from "./coi";

/* Generic modal: optional textarea + confirm. */
function ConfirmModal({ title, description, textLabel, textRequired, confirmLabel, danger, onConfirm, onClose }) {
  const [text, setText] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onConfirm(text.trim() || null);
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={go} className="stack">
        {description && <p className="muted">{description}</p>}
        <ErrorAlert error={error} />
        {textLabel && (
          <Field label={textLabel}>
            <textarea rows={4} required={textRequired} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
        )}
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className={`btn ${danger ? "btn-danger" : "btn-primary"}`} disabled={busy}>{busy ? "Working…" : confirmLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

function UploadModal({ manuscript, revision, onDone, onClose }) {
  const [file, setFile] = useState(null);
  const [response, setResponse] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await manuscriptsApi.uploadVersion(manuscript.id, file, response.trim() || null);
      onDone();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`Upload PDF v${manuscript.current_version_number + 1}`} onClose={onClose}>
      <form onSubmit={go} className="stack">
        <ErrorAlert error={error} />
        <Field label="PDF file" hint="application/pdf, max 20 MB">
          <input type="file" accept="application/pdf" required onChange={(e) => setFile(e.target.files[0])} />
        </Field>
        {revision && (
          <Field label="Response to reviewers" hint="Explain how you addressed each reviewer comment.">
            <textarea rows={6} value={response} onChange={(e) => setResponse(e.target.value)} />
          </Field>
        )}
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !file}>{busy ? "Uploading…" : "Upload"}</button>
        </div>
      </form>
    </Modal>
  );
}

// Authors and co-authors (by user ID or email) are rejected by the backend as editor or reviewer (409, conflict of interest).
const COI_SUFFIX = " — author (conflict of interest)";

function AssignEditorModal({ manuscript, onDone, onClose }) {
  const [members, setMembers] = useState(null);
  const [editorId, setEditorId] = useState(manuscript.assigned_editor_id || "");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetchAll((p) => journalsApi.members(manuscript.journal_id, p))
      // The backend rejects deactivated users (400), so they are not offered.
      .then((all) => setMembers(all.filter((m) => m.user.is_active && (m.role === "handling_editor" || m.role === "chief_editor"))))
      .catch(setError);
  }, [manuscript.journal_id]);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await manuscriptsApi.assignEditor(manuscript.id, Number(editorId));
      onDone();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Assign handling editor" onClose={onClose}>
      <form onSubmit={go} className="stack">
        <ErrorAlert error={error} />
        <Field label="Editor">
          <select required value={editorId} onChange={(e) => setEditorId(e.target.value)} disabled={!members}>
            <option value="">{members ? "Select an editor…" : "Loading…"}</option>
            {members?.map((m) => {
              const conflict = isManuscriptAuthor(manuscript, m.user);
              return (
                <option key={m.id} value={m.user_id} disabled={conflict}>
                  {m.user.full_name} — {ROLE_LABELS[m.role]}{conflict ? COI_SUFFIX : ""}
                </option>
              );
            })}
          </select>
        </Field>
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !editorId}>{busy ? "Assigning…" : "Assign"}</button>
        </div>
      </form>
    </Modal>
  );
}

const BLOCKING_INVITATION = ["pending", "accepted", "completed"];

function InviteReviewerModal({ manuscript, existing, onDone, onClose }) {
  const currentUserId = useAuth()?.user?.id;
  // Chief and Handling Editors can list journal members; if that ever fails, fall back to typing an ID.
  const [canListMembers, setCanListMembers] = useState(true);
  const [reviewers, setReviewers] = useState(null);
  const [reviewerId, setReviewerId] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetchAll((p) => journalsApi.members(manuscript.journal_id, { ...p, role: "reviewer" }))
      .then((all) => setReviewers(all.filter((m) => m.user.is_active)))
      .catch((e) => (e.status === 403 ? setCanListMembers(false) : setError(e)));
  }, [manuscript.journal_id]);
  // Only open or finished invitations block a re-invite; declined or expired ones can be re-sent (backend rule).
  const alreadyInvited = new Set(
    existing
      .filter((i) => i.review_round === manuscript.current_review_round && BLOCKING_INVITATION.includes(i.status))
      .map((i) => i.reviewer_id)
  );
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await reviewsApi.invite(manuscript.id, {
        reviewer_id: Number(reviewerId),
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
      });
      onDone();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`Invite reviewer — round ${manuscript.current_review_round}`} onClose={onClose}>
      <form onSubmit={go} className="stack">
        <ErrorAlert error={error} />
        {canListMembers ? (
          <Field label="Reviewer" hint="Only users with the reviewer role in this journal are listed. Authors, you yourself and the assigned editor are blocked (conflict of interest).">
            <select required value={reviewerId} onChange={(e) => setReviewerId(e.target.value)} disabled={!reviewers}>
              <option value="">{reviewers ? "Select a reviewer…" : "Loading…"}</option>
              {reviewers?.map((m) => {
                const conflict = reviewerConflict(manuscript, m.user, currentUserId);
                const invited = alreadyInvited.has(m.user_id);
                return (
                  <option key={m.id} value={m.user_id} disabled={invited || !!conflict}>
                    {m.user.full_name}{m.user.affiliation ? ` (${m.user.affiliation})` : ""}
                    {conflict ? ` — ${conflict}` : invited ? " — already invited" : ""}
                  </option>
                );
              })}
            </select>
          </Field>
        ) : (
          <Field label="Reviewer user ID" hint="The reviewer list could not be loaded for your account. Ask the Chief Editor for the reviewer's user ID.">
            <input type="number" min={1} required value={reviewerId} onChange={(e) => setReviewerId(e.target.value)} />
          </Field>
        )}
        <Field label="Due date (optional)" hint="Defaults to the journal's review SLA.">
          <input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </Field>
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !reviewerId}>{busy ? "Sending…" : "Send invitation"}</button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Plagiarism acceptance gate (mirrors the backend): when the journal requires a check, the latest
 * report for the current version must exist and must not be high_similarity.
 * Returns null (gate passes or not required), "missing", "high_similarity", or "unknown" while loading.
 */
function usePlagiarismGate(manuscript, required) {
  const [state, setState] = useState(required ? "unknown" : null);
  useEffect(() => {
    if (!required) return setState(null);
    let alive = true;
    plagiarismApi
      .listForManuscript(manuscript.id, { version_number: manuscript.current_version_number })
      .then((reports) => {
        if (!alive) return;
        const latest = reports[0]; // newest first
        setState(!latest ? "missing" : latest.status === "high_similarity" ? "high_similarity" : null);
      })
      // If the reports cannot be read, the backend still enforces the gate (409 handled below).
      .catch(() => alive && setState(null));
    return () => {
      alive = false;
    };
  }, [manuscript.id, manuscript.current_version_number, required]);
  return state;
}

const PLAGIARISM_GATE_TEXT = {
  missing: (v) => `no plagiarism report exists for the current version (v${v}).`,
  high_similarity: (v) => `the latest plagiarism report for v${v} shows high similarity.`,
};

function DecisionModal({ manuscript, isChief, minReviewers, completedReviews, requirePlagiarism, onDone, onClose }) {
  const [decision, setDecision] = useState("minor_revision");
  const [letter, setLetter] = useState("");
  const [override, setOverride] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // Set when the backend rejects an accept with 409 quality_gate_not_met (covers anything we could not check here).
  const [serverGate, setServerGate] = useState(false);
  const plagiarismGate = usePlagiarismGate(manuscript, requirePlagiarism);
  const accepting = decision === "accept";
  const reviewsShort = accepting && completedReviews < minReviewers;
  const plagiarismFails = accepting && (plagiarismGate === "missing" || plagiarismGate === "high_similarity");
  const gateFails = reviewsShort || plagiarismFails || (accepting && serverGate);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await decisionsApi.issue(manuscript.id, {
        decision,
        decision_letter: letter,
        override_reason: isChief && gateFails && override.trim() ? override.trim() : null,
      });
      onDone();
      onClose();
    } catch (err) {
      if (err.code === "quality_gate_not_met") setServerGate(true);
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`Editorial decision — round ${manuscript.current_review_round}`} onClose={onClose}>
      <form onSubmit={go} className="stack">
        <ErrorAlert error={error} />
        <div className="decision-options">
          {Object.entries(RECOMMENDATION_LABELS).map(([k, label]) => (
            <label key={k} className={`decision-option ${decision === k ? "active" : ""} opt-${k}`}>
              <input type="radio" name="decision" value={k} checked={decision === k} onChange={() => setDecision(k)} />
              {label}
            </label>
          ))}
        </div>
        <p className="muted small">
          Completed reviews this round: <strong>{completedReviews}</strong> / minimum <strong>{minReviewers}</strong>
          {requirePlagiarism && " · Plagiarism check required before acceptance"}
        </p>
        {gateFails && (
          <div className="alert alert-warn">
            Quality gate not met:
            <ul>
              {reviewsShort && <li>accepting requires at least {minReviewers} completed review(s).</li>}
              {plagiarismFails && <li>{PLAGIARISM_GATE_TEXT[plagiarismGate](manuscript.current_version_number)}</li>}
              {!reviewsShort && !plagiarismFails && <li>see the details above.</li>}
            </ul>
            {isChief ? "As Chief Editor you can override with a documented reason (audited)." : "Only the Chief Editor can override."}
          </div>
        )}
        <Field label="Decision letter to author">
          <textarea rows={7} required value={letter} onChange={(e) => setLetter(e.target.value)} />
        </Field>
        {isChief && gateFails && (
          <Field label="Quality gate override reason">
            <textarea rows={3} required value={override} onChange={(e) => setOverride(e.target.value)} />
          </Field>
        )}
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || (gateFails && !isChief)}>{busy ? "Recording…" : "Record decision"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

const TERMINAL = ["published", "rejected", "withdrawn"];
// Mirrors the backend state machine: production can only move to published, so it cannot be withdrawn.
const WITHDRAWABLE = ["draft", "submitted", "desk_review", "under_review", "revision_requested", "accepted"];

export default function ManuscriptActions({ manuscript: m, journal, viewer, invitations, reviews, onChange }) {
  const [modal, setModal] = useState(null);
  const close = () => setModal(null);
  const { isOwner, isEditor, isChief } = viewer;
  const requireDesk = journal?.workflow_config.require_desk_review;
  const minReviewers = journal?.workflow_config.min_reviewers ?? 1;
  const completedThisRound = (reviews || []).filter((r) => r.review_round === m.current_review_round).length;

  const buttons = [];

  if (isOwner) {
    if (m.status === "draft") {
      buttons.push(<Link key="edit" className="btn" to={`/manuscripts/${m.id}/edit`}>Edit draft</Link>);
      buttons.push(<button key="up" className="btn" onClick={() => setModal("upload")}>Upload PDF</button>);
      buttons.push(
        <button key="submit" className="btn btn-primary" disabled={!m.current_version_number} title={!m.current_version_number ? "Upload a PDF first" : ""} onClick={() => setModal("submit")}>
          Submit manuscript
        </button>
      );
    }
    if (m.status === "revision_requested") {
      buttons.push(<button key="rev" className="btn" onClick={() => setModal("upload-revision")}>Upload revised PDF</button>);
      buttons.push(<button key="resub" className="btn btn-primary" onClick={() => setModal("resubmit")}>Resubmit for review</button>);
    }
    if (WITHDRAWABLE.includes(m.status)) {
      buttons.push(<button key="wd" className="btn btn-danger-ghost" onClick={() => setModal("withdraw")}>Withdraw</button>);
    }
  }

  if (isEditor && !TERMINAL.includes(m.status) && m.status !== "draft") {
    if (isChief) buttons.push(<button key="assign" className="btn" onClick={() => setModal("assign")}>{m.assigned_editor_id ? "Reassign editor" : "Assign editor"}</button>);
    if (m.status === "submitted") {
      if (requireDesk) buttons.push(<button key="desk" className="btn btn-primary" onClick={() => setModal("desk")}>Start desk review</button>);
      else buttons.push(<button key="adv" className="btn btn-primary" onClick={() => setModal("advance")}>Send to peer review</button>);
    }
    if (m.status === "desk_review") {
      buttons.push(<button key="adv" className="btn btn-primary" onClick={() => setModal("advance")}>Send to peer review</button>);
      buttons.push(<button key="rej" className="btn btn-danger-ghost" onClick={() => setModal("desk-reject")}>Desk reject</button>);
    }
    if (m.status === "under_review") {
      buttons.push(<button key="inv" className="btn" onClick={() => setModal("invite")}>Invite reviewer</button>);
      buttons.push(<button key="dec" className="btn btn-primary" onClick={() => setModal("decision")}>Make decision</button>);
    }
  }

  if (buttons.length === 0) return null;

  return (
    <>
      <div className="action-bar">{buttons}</div>
      {modal === "upload" && <UploadModal manuscript={m} onDone={onChange} onClose={close} />}
      {modal === "upload-revision" && <UploadModal manuscript={m} revision onDone={onChange} onClose={close} />}
      {modal === "submit" && (
        <ConfirmModal title="Submit manuscript" description="After submission the draft can no longer be edited. The editorial office will be notified." textLabel="Cover note (optional)" confirmLabel="Submit" onConfirm={(n) => manuscriptsApi.submit(m.id, n).then(onChange)} onClose={close} />
      )}
      {modal === "resubmit" && (
        <ConfirmModal title="Resubmit revised manuscript" description="Make sure you have uploaded a new PDF version with your response to reviewers. The manuscript returns to peer review in the next round." textLabel="Note to editor (optional)" confirmLabel="Resubmit" onConfirm={(n) => manuscriptsApi.resubmit(m.id, n).then(onChange)} onClose={close} />
      )}
      {modal === "withdraw" && (
        <ConfirmModal title="Withdraw manuscript" description="Withdrawal is permanent and cannot be undone." textLabel="Reason (optional)" confirmLabel="Withdraw" danger onConfirm={(n) => manuscriptsApi.withdraw(m.id, n).then(onChange)} onClose={close} />
      )}
      {modal === "assign" && <AssignEditorModal manuscript={m} onDone={onChange} onClose={close} />}
      {modal === "desk" && (
        <ConfirmModal title="Start desk review" textLabel="Note (optional)" confirmLabel="Start desk review" onConfirm={(n) => manuscriptsApi.startDeskReview(m.id, n).then(onChange)} onClose={close} />
      )}
      {modal === "advance" && (
        <ConfirmModal title="Send to peer review" description="The manuscript moves to under review and review round 1 begins. You can then invite reviewers." textLabel="Note (optional)" confirmLabel="Send to review" onConfirm={(n) => manuscriptsApi.advanceToReview(m.id, n).then(onChange)} onClose={close} />
      )}
      {modal === "desk-reject" && (
        <ConfirmModal title="Desk reject" description="A documented rationale is required and stored in the audit history." textLabel="Rationale" textRequired confirmLabel="Reject" danger onConfirm={(r) => manuscriptsApi.deskReject(m.id, r).then(onChange)} onClose={close} />
      )}
      {modal === "invite" && <InviteReviewerModal manuscript={m} existing={invitations || []} onDone={onChange} onClose={close} />}
      {modal === "decision" && (
        <DecisionModal manuscript={m} isChief={isChief} minReviewers={minReviewers} completedReviews={completedThisRound} requirePlagiarism={!!journal?.workflow_config.require_plagiarism_check} onDone={onChange} onClose={close} />
      )}
    </>
  );
}
