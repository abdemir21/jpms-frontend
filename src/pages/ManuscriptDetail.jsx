import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { decisionsApi, editorInvitationsApi, journalsApi, manuscriptsApi, publicApi, reviewsApi } from "../api/endpoints";
import ManuscriptActions from "../components/ManuscriptActions";
import PdfPreview from "../components/PdfPreview";
import PlagiarismPanel from "../components/PlagiarismPanel";
import TechnicalChecksPanel from "../components/TechnicalChecksPanel";
import ReferenceChecksPanel from "../components/ReferenceChecksPanel";
import ApcPanel from "../components/ApcPanel";
import { EditorInvitationCard, useEditorInvitationAnswer } from "./EditorInvitations";
import { isManuscriptAuthor } from "../components/coi";
import {
  ANONYMITY_LABELS,
  Card,
  DoiDisplay,
  Empty,
  ErrorAlert,
  Loading,
  RECOMMENDATION_LABELS,
  StatusBadge,
  SuccessAlert,
  formatBytes,
  formatDate,
  humanize,
  useAsync,
} from "../components/ui";

const PIPELINE = ["draft", "submitted", "desk_review", "under_review", "revision_requested", "accepted", "production", "published"];

const optional = (p) => p.catch((e) => (e.status === 403 || e.status === 404 ? null : Promise.reject(e)));

/** Published article: link to the public page, or a note while its issue is still a draft. */
function PublishedBanner({ m, canManageIssues }) {
  const [visible, setVisible] = useState(null);
  useEffect(() => {
    publicApi.article(m.id).then(() => setVisible(true), () => setVisible(false));
  }, [m.id]);
  return (
    <div className={`alert ${visible === false ? "alert-warn" : "alert-success"}`}>
      Published{m.published_at ? ` on ${formatDate(m.published_at, false)}` : ""}
      {m.doi && <> with DOI <a href={`https://doi.org/${m.doi}`} target="_blank" rel="noreferrer">{m.doi}</a></>}.{" "}
      {visible === true && <Link to={`/articles/${m.id}`}>Open the public article page</Link>}
      {visible === false && (
        <>
          Readers cannot see it yet because its issue is still a draft.{" "}
          {canManageIssues && <Link to={`/journal-admin/${m.journal_id}/issues`}>Publish the issue in Volumes & issues</Link>}
        </>
      )}
    </div>
  );
}

export default function ManuscriptDetail() {
  const { manuscriptId } = useParams();
  const { user, isAdmin, isChiefOf, isEditorOf } = useAuth();
  const location = useLocation();
  const [notice, setNotice] = useState(location.state?.message || null);
  const [selectedTab, setTab] = useState("overview");
  const [downloadError, setDownloadError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [inviteError, setInviteError] = useState(null);

  // A message passed with navigate(..., { state: { message } }) — also when the page navigates to itself
  // (e.g. accepting the editor invitation from the banner), so this follows every navigation.
  useEffect(() => {
    setNotice(location.state?.message || null);
  }, [location.key, location.state]);

  // Opening another manuscript (e.g. from a plagiarism match) starts on Overview again,
  // so a tab the viewer may not have on the new manuscript is never requested.
  useEffect(() => {
    setTab("overview");
    setDownloadError(null);
    setInviteError(null);
  }, [manuscriptId]);

  const { data, loading, error, reload } = useAsync(async () => {
    const m = await manuscriptsApi.get(manuscriptId);
    const isOwner = m.submitter_id === user.id;
    // Conflict of interest: an author or co-author (by user ID or email) cannot act as editor on this manuscript (System Admins excepted).
    const conflicted = !isAdmin && isManuscriptAuthor(m, user);
    const isChief = isChiefOf(m.journal_id) && !conflicted;
    const isEditor = isChief || (m.assigned_editor_id === user.id && !conflicted);
    // A registered co-author (not the submitter) follows the manuscript read-only.
    const isCoAuthor = !isOwner && isManuscriptAuthor(m, user);
    // An editor with a pending editor invitation gets a read-only preview (no PDF until accepted).
    const mayBeInvited = !isOwner && !isEditor && !isAdmin && !!isEditorOf?.(m.journal_id);
    const [journal, versions, history, reviews, decisions, invitations, editorInvitations, myPending] = await Promise.all([
      journalsApi.get(m.journal_id),
      optional(manuscriptsApi.versions(m.id)),
      optional(manuscriptsApi.statusHistory(m.id)),
      optional(reviewsApi.reviewsFor(m.id)),
      isOwner || isCoAuthor || isEditor ? optional(decisionsApi.list(m.id)) : Promise.resolve(null),
      isEditor ? optional(reviewsApi.invitationsFor(m.id)) : Promise.resolve(null),
      isChief ? optional(editorInvitationsApi.forManuscript(m.id)) : Promise.resolve(null),
      mayBeInvited ? optional(editorInvitationsApi.mine({ status: "pending", page_size: 100 })) : Promise.resolve(null),
    ]);
    const pendingInvite = myPending?.items.find((i) => i.manuscript_id === m.id) || null;
    return {
      m,
      journal,
      versions: versions || [],
      versionsHidden: versions === null,
      history,
      reviews,
      decisions,
      invitations,
      editorInvitations,
      pendingInvite,
      viewer: {
        isChief,
        isEditor,
        isOwner,
        isCoAuthor,
        conflicted,
        invitedEditor: !!pendingInvite,
        isReviewer: !isOwner && !isCoAuthor && !isEditor && !conflicted && !pendingInvite,
      },
    };
  }, [manuscriptId, user.id]);
  const answer = useEditorInvitationAnswer(reload);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorAlert error={error} />;

  const { m, journal, versions, versionsHidden, history, reviews, decisions, invitations, editorInvitations, pendingInvite, viewer } = data;
  const masked = viewer.isReviewer && m.submitter_id === null;
  const terminal = ["rejected", "withdrawn"].includes(m.status);
  const stepIdx = PIPELINE.indexOf(m.status);

  const tabs = [
    ["overview", "Overview"],
    ["files", `Files (${versions.length})`],
    reviews && ["reviews", `Reviews (${reviews.length})`],
    (viewer.isEditor || viewer.isOwner || viewer.invitedEditor) && m.status !== "draft" && ["technical", "Technical check"],
    invitations && ["invitations", `Invitations (${invitations.length})`],
    editorInvitations && ["editor-invitations", `Editor invitations (${editorInvitations.length})`],
    decisions && ["decisions", `Decisions (${decisions.length})`],
    viewer.isEditor && ["plagiarism", "Plagiarism"],
    viewer.isEditor && m.current_version_number > 0 && m.status !== "draft" && ["references", "References"],
    history && ["history", "History"],
  ].filter(Boolean);
  // Fall back to Overview if the selected tab is not available for this viewer/manuscript.
  const tab = tabs.some(([k]) => k === selectedTab) ? selectedTab : "overview";

  const cancelInvitation = async (inv) => {
    if (!window.confirm(`Cancel the review invitation for ${inv.reviewer_name || `user #${inv.reviewer_id}`}?`)) return;
    setInviteError(null);
    try {
      await reviewsApi.cancel(inv.id);
      reload();
    } catch (e) {
      setInviteError(e);
    }
  };

  const download = async (v) => {
    setDownloadError(null);
    try {
      await manuscriptsApi.download(m.id, v.version_number, v.original_filename);
    } catch (e) {
      setDownloadError(e);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="breadcrumbs">
            {viewer.isOwner || viewer.isCoAuthor ? <Link to="/manuscripts">My submissions</Link> : viewer.isEditor ? <Link to={`/editorial/${m.journal_id}`}>Editorial queue</Link> : viewer.invitedEditor ? <Link to="/editor-invitations">Editor invitations</Link> : <Link to="/reviews">Review invitations</Link>}
            {" / "}#{m.id}
          </div>
          <h1 className="serif">{m.title}</h1>
          <div className="row wrap">
            <StatusBadge status={m.status} />
            <span className="muted"><Link to={`/journals/${journal.id}`}>{journal.title}</Link></span>
            <span className="pill">{ANONYMITY_LABELS[journal.workflow_config.anonymity_mode]}</span>
            {m.current_version_number > 0 && <span className="muted">v{m.current_version_number}</span>}
            {m.current_review_round > 0 && <span className="muted">Round {m.current_review_round}</span>}
          </div>
        </div>
      </header>

      {!terminal && (
        <ol className="pipeline">
          {PIPELINE.filter((s) => s !== "desk_review" || journal.workflow_config.require_desk_review || m.status === "desk_review").map((s) => {
            const idx = PIPELINE.indexOf(s);
            return (
              <li key={s} className={idx < stepIdx ? "done" : idx === stepIdx ? "current" : ""}>
                <span className="dot" />
                {humanize(s)}
              </li>
            );
          })}
        </ol>
      )}

      {viewer.conflicted && isChiefOf(m.journal_id) && (
        <div className="alert alert-info">
          You are an author of this manuscript, so editorial actions are not available to you here (conflict of interest).
        </div>
      )}

      {viewer.isCoAuthor && (
        <div className="alert alert-info">
          You are a co-author of this manuscript. You can follow its progress, files, reviews and decisions; only the submitting author can make changes.
        </div>
      )}

      {m.status === "published" && <PublishedBanner m={m} canManageIssues={viewer.isEditor} />}

      {masked && (
        <div className="alert alert-info">
          Double-anonymous review: author identities are hidden from you by the server. Do not attempt to identify the authors.
        </div>
      )}

      <SuccessAlert message={notice} onClose={() => setNotice(null)} />

      {pendingInvite && (
        <div className="stack-sm">
          <div className="alert alert-info">
            You have been invited to handle this manuscript as Handling Editor. This is a read-only preview; the PDF and editorial actions become available after you accept.
          </div>
          <ErrorAlert error={answer.error} onClose={answer.clearError} />
          <EditorInvitationCard inv={pendingInvite} onAccept={answer.accept} onDecline={answer.decline} busy={answer.busy} />
          {answer.modal}
        </div>
      )}

      <ManuscriptActions manuscript={m} journal={journal} viewer={viewer} invitations={invitations} reviews={reviews} editorInvitations={editorInvitations} onChange={reload} />

      <nav className="tabs">
        {tabs.map(([k, label]) => (
          <button key={k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>

      {tab === "overview" && (
        <div className="grid-2">
          <Card title="Abstract" className="span-2">
            {m.abstract ? <p className="prose">{m.abstract}</p> : <Empty>No abstract yet. It is required before the manuscript can be submitted.</Empty>}
            {m.keywords.length > 0 && (
              <div className="chips">{m.keywords.map((k) => <span key={k} className="chip chip-static">{k}</span>)}</div>
            )}
          </Card>
          <Card title="Authors">
            {m.co_authors.length === 0 ? (
              <Empty>{masked ? "Hidden (double-anonymous review)" : "No authors listed."}</Empty>
            ) : (
              <ol className="authors">
                {m.co_authors.map((a) => (
                  <li key={a.id}>
                    <strong>{a.full_name}</strong>
                    {a.is_corresponding && <span className="pill small">Corresponding</span>}
                    <div className="muted small">{[a.affiliation, a.email, a.orcid && `ORCID ${a.orcid}`].filter(Boolean).join(" · ")}</div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card title="Details">
            <dl className="dl">
              <dt>Subject area</dt><dd>{m.subject_area || "—"}</dd>
              <dt>Created</dt><dd>{formatDate(m.created_at)}</dd>
              <dt>Submitted</dt><dd>{formatDate(m.submitted_at)}</dd>
              <dt>In current stage since</dt><dd>{formatDate(m.stage_entered_at)}</dd>
              <dt>Decided</dt><dd>{formatDate(m.decided_at)}</dd>
              {viewer.isEditor && (
                <>
                  <dt>Assigned editor</dt>
                  <dd>{m.assigned_editor_id ? (m.assigned_editor_name || `User #${m.assigned_editor_id}`) : "Unassigned"}</dd>
                </>
              )}
              {m.issue_id && (<><dt>Issue</dt><dd>#{m.issue_id}{(viewer.isChief || viewer.isEditor) && <> · <Link to={`/journal-admin/${m.journal_id}/issues`}>Volumes & issues</Link></>}</dd></>)}
              {m.page_range && (<><dt>Pages</dt><dd>{m.page_range}</dd></>)}
              {m.published_at && (<><dt>Published</dt><dd>{formatDate(m.published_at)}</dd></>)}
              {(m.doi || ["accepted", "production"].includes(m.status)) && (<><dt>DOI</dt><dd><DoiDisplay doi={m.doi} status={m.status} /></dd></>)}
            </dl>
          </Card>
          {(viewer.isOwner || viewer.isChief) && (
            <ApcPanel manuscript={m} journal={journal} isPayer={viewer.isOwner} isChief={viewer.isChief} className="span-2" />
          )}
        </div>
      )}

      {tab === "files" && (
        <Card title="Version history">
          <ErrorAlert error={downloadError} onClose={() => setDownloadError(null)} />
          {versionsHidden ? (
            <Empty>{viewer.invitedEditor ? "The PDF becomes available after you accept the editor invitation." : "You do not have access to the PDF versions."}</Empty>
          ) : versions.length === 0 ? (
            <Empty>No PDF uploaded yet.</Empty>
          ) : (
            <div className="stack">
              {[...versions].reverse().map((v) => (
                <div key={v.id} className="version">
                  <div className="version-head">
                    <span className="version-tag">v{v.version_number}</span>
                    <div className="grow">
                      <div>{v.original_filename}</div>
                      <div className="muted small">{formatBytes(v.file_size_bytes)} · {v.extracted_text_length.toLocaleString()} chars extracted · {formatDate(v.created_at)}</div>
                    </div>
                    <button className="btn" onClick={() => setPreview(v)}>Preview</button>
                    <button className="btn" onClick={() => download(v)}>Download</button>
                  </div>
                  {v.response_to_reviewers && (
                    <details className="version-response">
                      <summary>Response to reviewers</summary>
                      <p className="prose">{v.response_to_reviewers}</p>
                    </details>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {preview && <PdfPreview key={preview.id} title={`PDF v${preview.version_number}`} load={() => manuscriptsApi.versionBlob(m.id, preview.version_number)} onClose={() => setPreview(null)} />}

      {tab === "reviews" && <ReviewsPanel reviews={reviews} viewer={viewer} />}

      {tab === "invitations" && (
        <Card title="Reviewer invitations">
          <ErrorAlert error={inviteError} onClose={() => setInviteError(null)} />
          {invitations.length === 0 ? (
            <Empty>No reviewers invited yet.</Empty>
          ) : (
            <table className="table">
              <thead><tr><th>Reviewer</th><th>Round</th><th>Status</th><th>Invited</th><th>Due</th><th>Responded</th><th /></tr></thead>
              <tbody>
                {invitations.map((i) => (
                  <tr key={i.id}>
                    <td>{i.reviewer_name || `User #${i.reviewer_id}`}<div className="muted small">{i.reviewer_email}</div></td>
                    <td>{i.review_round}</td>
                    <td><StatusBadge status={i.status} />{i.decline_reason && <div className="muted small">“{i.decline_reason}”</div>}</td>
                    <td>{formatDate(i.created_at, false)}</td>
                    <td>{formatDate(i.due_at, false)}</td>
                    <td>{formatDate(i.responded_at)}</td>
                    <td className="right">
                      {/* Backend allows cancelling pending invitations and accepted ones without a submitted review. */}
                      {(i.status === "pending" || i.status === "accepted") && (
                        <button className="btn btn-small btn-danger-ghost" onClick={() => cancelInvitation(i)}>Cancel</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "decisions" && (
        <Card title="Editorial decisions">
          {decisions.length === 0 ? (
            <Empty>No decision has been recorded yet.</Empty>
          ) : (
            <div className="stack">
              {decisions.map((d) => (
                <article key={d.id} className={`decision decision-${d.decision}`}>
                  <header>
                    <strong>{RECOMMENDATION_LABELS[d.decision]}</strong>
                    <span className="muted small">Round {d.review_round} · v{d.manuscript_version_number} · {formatDate(d.created_at)}</span>
                  </header>
                  <p className="prose">{d.decision_letter}</p>
                  {d.override_reason && <div className="alert alert-warn small">Quality gate overridden by Chief Editor: {d.override_reason}</div>}
                </article>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "plagiarism" && <PlagiarismPanel manuscript={m} journal={journal} />}

      {tab === "technical" && <TechnicalChecksPanel manuscript={m} journal={journal} />}

      {tab === "references" && <ReferenceChecksPanel manuscript={m} />}

      {tab === "editor-invitations" && (
        <EditorInvitationsTab invitations={editorInvitations} onChange={reload} />
      )}

      {tab === "history" && (
        <Card title="Status audit trail">
          <ol className="timeline">
            {history.map((h) => (
              <li key={h.id}>
                <div className="timeline-dot" />
                <div>
                  <div><StatusBadge status={h.from_status} /> → <StatusBadge status={h.to_status} /></div>
                  <div className="muted small">{formatDate(h.created_at)}{h.changed_by_name ? ` · by ${h.changed_by_name}` : h.changed_by_id ? ` · by user #${h.changed_by_id}` : ""}</div>
                  {h.note && <p className="prose small">{h.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}

function ReviewsPanel({ reviews, viewer }) {
  if (reviews.length === 0) {
    return (
      <Card>
        <Empty>{viewer.isOwner ? "Reviews become visible after the editor records a decision for the round." : "No reviews submitted yet."}</Empty>
      </Card>
    );
  }
  const rounds = [...new Set(reviews.map((r) => r.review_round))].sort((a, b) => b - a);
  return (
    <div className="stack">
      {rounds.map((round) => (
        <Card key={round} title={`Round ${round}`}>
          <div className="stack">
            {reviews.filter((r) => r.review_round === round).map((r) => (
              <article key={r.id} className="review">
                <header>
                  <div>
                    <strong>{r.reviewer_name || r.reviewer_label}</strong>
                    {r.reviewer_name && <span className="muted small"> · {r.reviewer_label}</span>}
                    {r.reviewer_affiliation && <div className="muted small">{r.reviewer_affiliation}</div>}
                  </div>
                  <span className={`badge badge-rec-${r.recommendation}`}>{RECOMMENDATION_LABELS[r.recommendation]}</span>
                </header>
                <div className="scores">
                  {[["Originality", r.originality_score], ["Methodology", r.methodology_score], ["Clarity", r.clarity_score], ["Significance", r.significance_score]].map(([k, v]) => (
                    <div key={k} className="score">
                      <span className="muted small">{k}</span>
                      <div className="score-bar"><span style={{ width: `${v * 20}%` }} /></div>
                      <strong>{v}/5</strong>
                    </div>
                  ))}
                </div>
                <h4>Comments to author</h4>
                <p className="prose">{r.comments_to_author}</p>
                {r.confidential_comments_to_editor && (
                  <div className="confidential">
                    <h4>Confidential comments to editor</h4>
                    <p className="prose">{r.confidential_comments_to_editor}</p>
                  </div>
                )}
                <footer className="muted small">Submitted {formatDate(r.submitted_at)}</footer>
              </article>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

/* [FE] 35: editor invitation history for Chief Editors, with Cancel for pending ones. */
function EditorInvitationsTab({ invitations, onChange }) {
  const [error, setError] = useState(null);
  const cancel = async (inv) => {
    if (!window.confirm(`Cancel the editor invitation for ${inv.editor_name || `user #${inv.editor_id}`}?`)) return;
    setError(null);
    try {
      await editorInvitationsApi.cancel(inv.id);
      onChange();
    } catch (e) {
      setError(e);
    }
  };
  return (
    <Card title="Handling Editor invitations">
      <ErrorAlert error={error} onClose={() => setError(null)} />
      {invitations.length === 0 ? (
        <Empty>No editor invitations yet. New submissions are offered to a suitable editor automatically, or use "Invite editor".</Empty>
      ) : (
        <table className="table">
          <thead>
            <tr><th>Editor</th><th>Status</th><th>Sent</th><th>Answer by</th><th>Note</th><th /></tr>
          </thead>
          <tbody>
            {invitations.map((inv) => (
              <tr key={inv.id}>
                <td>{inv.editor_name || `User #${inv.editor_id}`}<div className="muted small">{inv.editor_email}</div></td>
                <td><StatusBadge status={inv.status} /></td>
                <td>{formatDate(inv.created_at)}<div className="muted small">{inv.is_automated ? "Automatic" : "Manual"}</div></td>
                <td>{formatDate(inv.due_at)}</td>
                <td className="small">{inv.decline_reason || (inv.responded_at ? `Answered ${formatDate(inv.responded_at)}` : "—")}</td>
                <td className="right">
                  {inv.status === "pending" && <button className="btn btn-small btn-danger-ghost" onClick={() => cancel(inv)}>Cancel</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}
