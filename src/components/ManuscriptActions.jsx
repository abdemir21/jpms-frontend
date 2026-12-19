import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { decisionsApi, editorInvitationsApi, fetchAll, journalsApi, manuscriptsApi, plagiarismApi, publicApi, reviewsApi, volumesApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { ErrorAlert, Field, Modal, RECOMMENDATION_LABELS, ROLE_LABELS } from "./ui";
import { isManuscriptAuthor, reviewerConflict } from "./coi";
import { CandidateDetails, CandidateSelect, buildCandidates } from "./candidates";
import { issueLabel, loadVolumesWithIssues } from "../pages/JournalIssues";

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

function UploadModal({ manuscript, revision, cameraReady, onDone, onClose }) {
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
    <Modal title={`${cameraReady ? "Upload final (camera-ready) PDF" : "Upload PDF"} v${manuscript.current_version_number + 1}`} onClose={onClose}>
      <form onSubmit={go} className="stack">
        {cameraReady && <p className="muted small">The newest PDF version is the one readers get when the article is published.</p>}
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

// Recommendations are optional: if they cannot be loaded (e.g. 403), the plain member list is used.
const optionalList = (p) => p.catch(() => null);

/**
 * mode "assign": assign directly (POST /assign-editor).
 * mode "invite": send an editor invitation the editor accepts or declines ([FE] 35, backend 10b).
 */
function AssignEditorModal({ manuscript, mode = "assign", pendingEditorIds = [], onDone, onClose }) {
  const inviting = mode === "invite";
  const [candidates, setCandidates] = useState(null);
  const [editorId, setEditorId] = useState(!inviting && manuscript.assigned_editor_id ? String(manuscript.assigned_editor_id) : "");
  const [dueAt, setDueAt] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    Promise.all([
      optionalList(manuscriptsApi.recommendedEditors(manuscript.id, { include_conflicted: true })),
      fetchAll((p) => journalsApi.members(manuscript.journal_id, p)),
    ])
      .then(([recommendations, all]) => {
        // The backend rejects deactivated users (400), so they are not offered.
        const members = all.filter((m) => m.user.is_active && (m.role === "handling_editor" || m.role === "chief_editor"));
        const active = new Set(members.map((m) => m.user_id));
        setCandidates(
          buildCandidates({
            recommendations: recommendations?.filter((r) => active.has(r.user_id)) ?? null,
            members,
            hardConflict: (u) => (isManuscriptAuthor(manuscript, u) ? "author (conflict of interest)" : null),
            blockAllCoi: inviting,
          })
        );
      })
      .catch(setError);
  }, [manuscript, inviting]);
  const selected = candidates?.find((c) => String(c.user_id) === editorId);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (inviting) {
        await editorInvitationsApi.create(manuscript.id, { editor_id: Number(editorId), due_at: dueAt ? new Date(dueAt).toISOString() : null });
      } else {
        await manuscriptsApi.assignEditor(manuscript.id, Number(editorId));
      }
      onDone();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const needsConfirm = selected?.warnings.length > 0;
  return (
    <Modal title={inviting ? "Invite handling editor" : "Assign handling editor"} onClose={onClose}>
      <form onSubmit={go} className="stack">
        <ErrorAlert error={error} />
        <Field label="Editor" hint={`Ranked by topic match and workload. ${inviting ? "Editors with any conflict of interest" : "Authors of this manuscript"} are blocked${inviting ? "" : " (conflict of interest)"}.`}>
          <CandidateSelect
            candidates={candidates}
            value={editorId}
            onChange={(v) => { setEditorId(v); setConfirmed(false); }}
            placeholder="Select an editor…"
            ariaLabel="Editor"
            extraLabel={(c) => (c.role ? ROLE_LABELS[c.role] : null)}
            disabledReason={(c) =>
              inviting && pendingEditorIds.includes(c.user_id) ? "invitation pending" : inviting && c.user_id === manuscript.assigned_editor_id ? "already assigned" : null
            }
          />
        </Field>
        <CandidateDetails candidate={selected} confirmed={confirmed} onConfirm={setConfirmed} noun="editor" />
        {inviting && (
          <Field label="Answer by (optional)" hint="Defaults to the journal's editor invitation deadline.">
            <input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
          </Field>
        )}
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !editorId || (needsConfirm && !confirmed)}>
            {busy ? (inviting ? "Sending…" : "Assigning…") : inviting ? "Send invitation" : "Assign"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Send to peer review; a Chief Editor can override a failed technical check with a reason (409 technical_check_failed). */
function AdvanceModal({ manuscript, isChief, onDone, onClose }) {
  const [note, setNote] = useState("");
  const [override, setOverride] = useState("");
  const [gateFailed, setGateFailed] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await manuscriptsApi.advanceToReview(manuscript.id, note.trim() || null, gateFailed && isChief ? override.trim() : null);
      onDone();
      onClose();
    } catch (err) {
      if (err.code === "technical_check_failed") setGateFailed(true);
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Send to peer review" onClose={onClose}>
      <form onSubmit={go} className="stack">
        <p className="muted">The manuscript moves to under review and review round 1 begins. You can then invite reviewers.</p>
        <ErrorAlert error={error} />
        <Field label="Note (optional)">
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {gateFailed && !isChief && <div className="alert alert-info small">Only the Chief Editor can send this manuscript to review before the technical check passes.</div>}
        {gateFailed && isChief && (
          <Field label="Reason for overriding the technical check" hint="Required. It is stored in the manuscript history.">
            <textarea rows={3} required value={override} onChange={(e) => setOverride(e.target.value)} />
          </Field>
        )}
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || (gateFailed && !isChief)}>{busy ? "Working…" : gateFailed && isChief ? "Override and send to review" : "Send to review"}</button>
        </div>
      </form>
    </Modal>
  );
}

const BLOCKING_INVITATION = ["pending", "accepted", "completed"];

function InviteReviewerModal({ manuscript, existing, onDone, onClose }) {
  const currentUserId = useAuth()?.user?.id;
  // If neither the recommendations nor the member list can be loaded, fall back to typing an ID.
  const [manualId, setManualId] = useState(false);
  const [candidates, setCandidates] = useState(null);
  const [reviewerId, setReviewerId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [dueAt, setDueAt] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let membersError = null;
    Promise.all([
      optionalList(manuscriptsApi.recommendedReviewers(manuscript.id, { include_conflicted: true })),
      fetchAll((p) => journalsApi.members(manuscript.journal_id, { ...p, role: "reviewer" })).catch((e) => {
        membersError = e;
        return null;
      }),
    ]).then(([recommendations, all]) => {
      if (!recommendations && !all) {
        if (membersError?.status === 403) setManualId(true);
        else setError(membersError);
        return;
      }
      const members = all ? all.filter((m) => m.user.is_active) : null;
      const active = members ? new Set(members.map((m) => m.user_id)) : null;
      setCandidates(
        buildCandidates({
          recommendations: recommendations && active ? recommendations.filter((r) => active.has(r.user_id)) : recommendations,
          members,
          hardConflict: (u) => reviewerConflict(manuscript, u, currentUserId),
        })
      );
    });
  }, [manuscript, currentUserId]);
  // Only open or finished invitations block a re-invite; declined or expired ones can be re-sent (backend rule).
  const alreadyInvited = new Set(
    existing
      .filter((i) => i.review_round === manuscript.current_review_round && BLOCKING_INVITATION.includes(i.status))
      .map((i) => i.reviewer_id)
  );
  const selected = candidates?.find((c) => String(c.user_id) === reviewerId);
  const needsConfirm = selected?.warnings.length > 0;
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
        {!manualId ? (
          <Field
            label="Reviewer"
            hint="Ranked by topic match and workload. Authors, you yourself and the assigned editor are blocked; shared affiliation or prior co-authorship is shown as a warning."
          >
            <CandidateSelect
              candidates={candidates}
              value={reviewerId}
              onChange={(v) => { setReviewerId(v); setConfirmed(false); }}
              placeholder="Select a reviewer…"
              ariaLabel="Reviewer"
              disabledReason={(c) => (alreadyInvited.has(c.user_id) ? "already invited" : null)}
            />
          </Field>
        ) : (
          <Field label="Reviewer user ID" hint="The reviewer list could not be loaded for your account. Ask the Chief Editor for the reviewer's user ID.">
            <input type="number" min={1} required value={reviewerId} onChange={(e) => setReviewerId(e.target.value)} />
          </Field>
        )}
        <CandidateDetails candidate={selected} confirmed={confirmed} onConfirm={setConfirmed} noun="reviewer" />
        <Field label="Due date (optional)" hint="Defaults to the journal's review SLA.">
          <input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </Field>
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !reviewerId || (needsConfirm && !confirmed)}>{busy ? "Sending…" : "Send invitation"}</button>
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


/* ---------- Production & publication ([FE] 46, backend 13a/13c) ---------- */

/** Issue picker for the manuscript's journal: draft and published issues, grouped by volume. */
function IssueSelect({ journalId, value, onChange, required }) {
  const [volumes, setVolumes] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    loadVolumesWithIssues(journalId).then(setVolumes).catch(setError);
  }, [journalId]);
  if (error) return <ErrorAlert error={error} />;
  const empty = volumes && volumes.every((v) => v.issues.length === 0);
  return (
    <Field label={`Issue${required ? "" : " (optional)"}`} hint={empty ? "This journal has no issues yet. A Chief Editor creates them under Settings → Volumes & issues." : "The article appears in this issue once published."}>
      <select value={value} onChange={(e) => onChange(e.target.value)} required={required} disabled={!volumes}>
        <option value="">{volumes ? "— Choose an issue —" : "Loading issues…"}</option>
        {(volumes || []).filter((v) => v.issues.length).map((v) => (
          <optgroup key={v.id} label={`Volume ${v.number} (${v.year})${v.title ? ` — ${v.title}` : ""}`}>
            {v.issues.map((i) => (
              <option key={i.id} value={i.id}>{issueLabel(v, i)}{i.status === "draft" ? " (draft issue: public after the issue is published)" : ""}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </Field>
  );
}

const PAGE_RANGE_HINT = "For example 1-14 or e1024";

/** mode "start": accepted -> production; mode "edit": change issue / pages while in production. */
function ProductionModal({ manuscript: m, mode, onDone, onClose }) {
  const starting = mode === "start";
  const [issueId, setIssueId] = useState(m.issue_id ? String(m.issue_id) : "");
  const [pageRange, setPageRange] = useState(m.page_range || "");
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const data = { issue_id: issueId ? Number(issueId) : null, page_range: pageRange.trim() || null };
    try {
      if (starting) await manuscriptsApi.startProduction(m.id, { ...data, note: note.trim() || null });
      else await manuscriptsApi.updateProduction(m.id, data);
      onDone();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={starting ? "Start production" : "Production details"} onClose={onClose}>
      <form onSubmit={go} className="stack">
        {starting && (
          <p className="muted">
            Production prepares the accepted manuscript for publication: choose the issue and pages, and upload the final PDF if needed.
            A reference check runs automatically.
          </p>
        )}
        <ErrorAlert error={error} />
        <IssueSelect journalId={m.journal_id} value={issueId} onChange={setIssueId} />
        <Field label="Pages (optional)" hint={PAGE_RANGE_HINT}><input value={pageRange} maxLength={64} onChange={(e) => setPageRange(e.target.value)} /></Field>
        {starting && <Field label="Note (optional)"><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : starting ? "Start production" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}

/** production -> published. The backend mints the DOI; APC must be paid/waived unless a Chief Editor overrides. */
function PublishModal({ manuscript: m, journal, isChief, onDone, onClose }) {
  const [issueId, setIssueId] = useState(m.issue_id ? String(m.issue_id) : "");
  const [pageRange, setPageRange] = useState(m.page_range || "");
  const [note, setNote] = useState("");
  const [override, setOverride] = useState("");
  const [needsOverride, setNeedsOverride] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState(null);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await manuscriptsApi.publish(m.id, {
        issue_id: issueId ? Number(issueId) : null,
        page_range: pageRange.trim() || null,
        note: note.trim() || null,
        override_reason: needsOverride && override.trim() ? override.trim() : null,
      });
      // An article in a draft issue is only public once the issue is published (backend rule).
      const visible = await publicApi.article(m.id).then(() => true, () => false);
      setPublished({ ...res, visible });
    } catch (err) {
      if (err.code === "apc_payment_required" && isChief) setNeedsOverride(true);
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const finish = () => {
    onDone();
    onClose();
  };
  const publishIssue = async () => {
    setBusy(true);
    setError(null);
    try {
      await volumesApi.updateIssue(m.journal_id, published.issue_id, { status: "published" });
      setPublished({ ...published, visible: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  if (published) {
    return (
      <Modal title="Article published" onClose={finish}>
        <div className="stack">
          {published.visible ? (
            <div className="alert alert-success">The article is now open access. The author has been notified.</div>
          ) : (
            <div className="alert alert-warn">
              The article is published, but its issue is still a <strong>draft</strong>, so readers cannot see it yet. It becomes public when the issue is published.
              {isChief && (
                <div className="row" style={{ marginTop: 8 }}>
                  <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={publishIssue}>{busy ? "Publishing issue…" : "Publish the issue now"}</button>
                </div>
              )}
            </div>
          )}
          <ErrorAlert error={error} />
          <dl className="dl">
            <dt>DOI</dt><dd>{published.doi ? <a href={`https://doi.org/${published.doi}`} target="_blank" rel="noreferrer">{published.doi}</a> : "—"}</dd>
            {published.page_range && (<><dt>Pages</dt><dd>{published.page_range}</dd></>)}
          </dl>
          <div className="row end">
            {published.visible && <Link className="btn" to={`/articles/${m.id}`}>View public article</Link>}
            <button type="button" className="btn btn-primary" onClick={finish}>Done</button>
          </div>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Publish article" onClose={onClose}>
      <form onSubmit={go} className="stack">
        <p className="muted">
          Publishing makes the article public (HTML, PDF and citations) and gives it a DOI under the prefix <code>{journal?.doi_prefix || "—"}</code>. This cannot be undone.
        </p>
        {journal?.apc_enabled && !needsOverride && <p className="muted small">This journal charges an APC: it must be paid or waived before publishing.</p>}
        <ErrorAlert error={error} />
        <IssueSelect journalId={m.journal_id} value={issueId} onChange={setIssueId} required />
        <Field label="Pages (optional)" hint={PAGE_RANGE_HINT}><input value={pageRange} maxLength={64} onChange={(e) => setPageRange(e.target.value)} /></Field>
        <Field label="Note (optional)"><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {needsOverride && (
          <Field label="Override reason (Chief Editor)" hint="Publish without a paid or waived APC. The reason is stored in the audit history.">
            <textarea rows={3} required maxLength={2000} value={override} onChange={(e) => setOverride(e.target.value)} />
          </Field>
        )}
        <div className="row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Publishing…" : needsOverride ? "Publish with override" : "Publish"}</button>
        </div>
      </form>
    </Modal>
  );
}

const TERMINAL = ["published", "rejected", "withdrawn"];
// Mirrors the backend state machine: production can only move to published, so it cannot be withdrawn.
const WITHDRAWABLE = ["draft", "submitted", "desk_review", "under_review", "revision_requested", "accepted"];

export default function ManuscriptActions({ manuscript: m, journal, viewer, invitations, reviews, editorInvitations, onChange }) {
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
    if (isChief && !m.assigned_editor_id) buttons.push(<button key="invite-editor" className="btn" onClick={() => setModal("invite-editor")}>Invite editor</button>);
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
    if (m.status === "accepted") {
      buttons.push(<button key="prod" className="btn btn-primary" onClick={() => setModal("production")}>Start production</button>);
    }
    if (m.status === "production") {
      buttons.push(<button key="prod-edit" className="btn" onClick={() => setModal("production-edit")}>Issue & pages</button>);
      buttons.push(<button key="final" className="btn" onClick={() => setModal("upload-final")}>Upload final PDF</button>);
      buttons.push(<button key="pub" className="btn btn-primary" onClick={() => setModal("publish")}>Publish</button>);
    }
  }

  if (buttons.length === 0) return null;

  return (
    <>
      <div className="action-bar">{buttons}</div>
      {modal === "upload" && <UploadModal manuscript={m} onDone={onChange} onClose={close} />}
      {modal === "upload-revision" && <UploadModal manuscript={m} revision onDone={onChange} onClose={close} />}
      {modal === "upload-final" && <UploadModal manuscript={m} cameraReady onDone={onChange} onClose={close} />}
      {modal === "production" && <ProductionModal manuscript={m} mode="start" onDone={onChange} onClose={close} />}
      {modal === "production-edit" && <ProductionModal manuscript={m} mode="edit" onDone={onChange} onClose={close} />}
      {modal === "publish" && <PublishModal manuscript={m} journal={journal} isChief={isChief} onDone={onChange} onClose={close} />}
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
      {modal === "invite-editor" && (
        <AssignEditorModal
          manuscript={m}
          mode="invite"
          pendingEditorIds={(editorInvitations || []).filter((i) => i.status === "pending").map((i) => i.editor_id)}
          onDone={onChange}
          onClose={close}
        />
      )}
      {modal === "desk" && (
        <ConfirmModal title="Start desk review" textLabel="Note (optional)" confirmLabel="Start desk review" onConfirm={(n) => manuscriptsApi.startDeskReview(m.id, n).then(onChange)} onClose={close} />
      )}
      {modal === "advance" && (
        <AdvanceModal manuscript={m} isChief={isChief} onDone={onChange} onClose={close} />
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
