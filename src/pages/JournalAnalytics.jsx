import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { journalsApi, usersApi } from "../api/endpoints";
import JournalAdminNav from "../components/JournalAdminNav";
import { Card, Empty, ErrorAlert, Loading, StatusBadge, formatDate, useAsync } from "../components/ui";

// [FE] 52: journal analytics dashboard (backend 13f) and reviewer statistics (backend 14e).

export const pct = (rate) => (rate === null || rate === undefined ? "—" : `${Math.round(rate * 100)}%`);
export const days = (d) => (d === null || d === undefined ? "—" : `${Number(d).toFixed(1)} days`);

const WORKFLOW_ORDER = ["submitted", "desk_review", "under_review", "revision_requested", "accepted", "production", "published", "rejected", "withdrawn"];

function Stat({ label, value, hint }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="muted small">{hint}</div>}
    </div>
  );
}

/** [FE] 52: switch journal when the user manages several (same page, other journal). */
function JournalSwitcher({ journalId }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Analytics is for Chief Editors; reviewer statistics also for Handling Editors.
  const options = (pathname.endsWith("/analytics") ? auth?.chiefJournals : auth?.editorJournals) || [];
  if (options.length < 2) return null;
  return (
    <select aria-label="Journal" value={journalId} onChange={(e) => navigate(pathname.replace(/journal-admin\/\d+/, `journal-admin/${e.target.value}`))}>
      {options.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
    </select>
  );
}

function JournalPage({ title, intro, children }) {
  const { journalId } = useParams();
  const { data: journal, loading, error } = useAsync(() => journalsApi.get(journalId), [journalId]);
  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="breadcrumbs"><Link to={`/journals/${journal.id}`}>{journal.title}</Link> / {title}</div>
          <h1>{title}</h1>
          <p className="muted">{intro}</p>
        </div>
        <JournalSwitcher journalId={String(journal.id)} />
      </header>
      <JournalAdminNav journal={journal} />
      {children(journal)}
    </div>
  );
}

/** /journal-admin/:journalId/analytics (Chief Editor / System Admin). */
export default function JournalAnalytics() {
  return (
    <JournalPage title="Analytics" intro="Submissions, decisions, publication times and reader engagement.">
      {(journal) => <AnalyticsBody journalId={journal.id} />}
    </JournalPage>
  );
}

function AnalyticsBody({ journalId }) {
  const [top, setTop] = useState(5);
  const { data: a, loading, error } = useAsync(() => journalsApi.analytics(journalId, { top_limit: top }), [journalId, top]);
  if (loading && !a) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  const statuses = WORKFLOW_ORDER.filter((s) => s in a.submissions_by_status);
  const max = Math.max(1, ...statuses.map((s) => a.submissions_by_status[s]));
  return (
    <div className="stack">
      <div className="stats-row">
        <Stat label="Submissions" value={a.total_submissions} />
        <Stat label="Decisions" value={a.decided_count} hint={`${a.accepted_count} accepted · ${a.rejected_count} rejected`} />
        <Stat label="Acceptance rate" value={pct(a.acceptance_rate)} />
        <Stat label="Rejection rate" value={pct(a.rejection_rate)} />
        <Stat label="Time to first decision" value={days(a.avg_days_to_first_decision)} hint="average" />
        <Stat label="Time to publication" value={days(a.avg_days_to_publication)} hint="average, from submission" />
        <Stat label="Article views" value={a.total_views} />
        <Stat label="PDF downloads" value={a.total_downloads} />
      </div>
      <div className="grid-2 align-start">
        <Card title="Manuscripts by status">
          <table className="table">
            <tbody>
              {statuses.map((s) => (
                <tr key={s}>
                  <td><StatusBadge status={s} /></td>
                  <td className="grow">
                    <div className="bar" aria-hidden="true"><span style={{ width: `${(a.submissions_by_status[s] / max) * 100}%` }} /></div>
                  </td>
                  <td className="right"><strong>{a.submissions_by_status[s]}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card
          title="Most read articles"
          actions={
            <select value={top} onChange={(e) => setTop(Number(e.target.value))} aria-label="Number of articles">
              {[5, 10, 20].map((n) => <option key={n} value={n}>Top {n}</option>)}
            </select>
          }
        >
          {a.top_articles.length === 0 ? (
            <Empty>No published articles yet.</Empty>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Article</th><th className="right">Views</th><th className="right">Downloads</th></tr></thead>
                <tbody>
                  {a.top_articles.map((t) => (
                    <tr key={t.manuscript_id}>
                      <td>
                        <Link to={`/articles/${t.manuscript_id}`}>{t.title}</Link>
                        <div className="muted small">{t.doi ? `doi:${t.doi}` : ""}{t.published_at ? ` · ${formatDate(t.published_at, false)}` : ""}</div>
                      </td>
                      <td className="right">{t.view_count}</td>
                      <td className="right">{t.download_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/** /journal-admin/:journalId/reviewers (Chief Editor, Handling Editor, System Admin). */
export function JournalReviewerStats() {
  return (
    <JournalPage title="Reviewer statistics" intro="Workload, response time and completion rate of every reviewer of this journal.">
      {(journal) => <ReviewerTable journalId={journal.id} />}
    </JournalPage>
  );
}

function ReviewerTable({ journalId }) {
  const { data, loading, error } = useAsync(() => journalsApi.reviewerStats(journalId), [journalId]);
  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  return (
    <Card title={`${data.total_reviewers} reviewer${data.total_reviewers === 1 ? "" : "s"}`}>
      {data.reviewers.length === 0 ? (
        <Empty>No reviewers in this journal yet.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Reviewer</th><th className="right">Invited</th><th className="right">Accepted</th><th className="right">Declined</th>
                <th className="right">Completed</th><th>Active load</th><th>This year</th><th className="right">Completion</th>
                <th className="right">Avg. response</th><th className="right">Avg. turnaround</th>
              </tr>
            </thead>
            <tbody>
              {data.reviewers.map((r) => (
                <tr key={r.user_id}>
                  <td>
                    <strong>{r.full_name}</strong>
                    {!r.is_available && <span className="pill small">Unavailable</span>}
                    <div className="muted small">{r.affiliation || r.email}</div>
                  </td>
                  <td className="right">{r.total_invited}</td>
                  <td className="right">{r.accepted_count}</td>
                  <td className="right">{r.declined_count}</td>
                  <td className="right">{r.completed_count}</td>
                  <td>{r.active_load} / {r.max_active_reviews}</td>
                  <td>{r.annual_load} / {r.annual_review_quota}</td>
                  <td className="right">{pct(r.completion_rate)}</td>
                  <td className="right">{days(r.avg_response_days)}</td>
                  <td className="right">{days(r.avg_review_turnaround_days)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** Reviews page: the signed-in reviewer's own statistics (GET /users/me/reviewer-stats). */
export function MyReviewerStats() {
  const { data: s, error } = useAsync(() => usersApi.reviewerStats(), []);
  if (error || !s || s.total_invited === 0) return null;
  return (
    <Card title="My reviewer statistics">
      <div className="stats-row">
        <Stat label="Invitations" value={s.total_invited} hint={`${s.accepted_count} accepted · ${s.declined_count} declined`} />
        <Stat label="Completed reviews" value={s.completed_count} />
        <Stat label="Active reviews" value={`${s.active_load} / ${s.max_active_reviews}`} />
        <Stat label="This year" value={`${s.annual_load} / ${s.annual_review_quota}`} hint="annual quota" />
        <Stat label="Completion rate" value={pct(s.completion_rate)} />
        <Stat label="Avg. response" value={days(s.avg_response_days)} />
        <Stat label="Avg. turnaround" value={days(s.avg_review_turnaround_days)} />
      </div>
    </Card>
  );
}
