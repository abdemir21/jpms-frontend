import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { journalsApi, manuscriptsApi, notificationsApi, reviewsApi } from "../api/endpoints";
import { DoiDisplay, Empty, ErrorAlert, Loading, StatusBadge, formatDate, humanize, parseDate, useAsync } from "../components/ui";
import Icon, { BookIllustration } from "../components/icons";
import { useRoleLabel } from "../components/Layout";

const IN_REVIEW = ["submitted", "desk_review", "under_review", "revision_requested"];
const ACCEPTED = ["accepted", "production", "published"];

function countStats(items) {
  return {
    total: items.length,
    review: items.filter((m) => IN_REVIEW.includes(m.status)).length,
    accepted: items.filter((m) => ACCEPTED.includes(m.status)).length,
    rejected: items.filter((m) => m.status === "rejected").length,
  };
}

const sortDate = (m) => m.submitted_at || m.created_at;
const byNewest = (a, b) => parseDate(sortDate(b)) - parseDate(sortDate(a));

function timeAgo(value) {
  if (!value) return "";
  const s = Math.max(0, (Date.now() - parseDate(value)) / 1000);
  if (s < 60) return "just now";
  const units = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [u, sec] of units) {
    const n = Math.floor(s / sec);
    if (n >= 1) return n === 1 && u === "day" ? "Yesterday" : `${n} ${u}${n > 1 ? "s" : ""} ago`;
  }
  return "";
}

const authorOf = (m) => {
  const a = m.co_authors?.find((x) => x.is_corresponding) || m.co_authors?.[0];
  if (!a) return "—";
  const parts = a.full_name.replace(/^(Dr\.|Prof\.)\s*/i, "").split(/\s+/);
  return parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}` : parts[0];
};

/* ---------- shared pieces ---------- */

function StatCards({ stats, totalLabel, compact }) {
  const cards = [
    ["file", stats.total, totalLabel, "tone-purple"],
    ["clock", stats.review, "Under Review", "tone-lilac"],
    ["checkCircle", stats.accepted, "Accepted", "tone-green"],
    ["xCircle", stats.rejected, "Rejected", "tone-red"],
  ];
  return (
    <div className={`stat-grid ${compact ? "stacked" : ""}`}>
      {cards.map(([icon, value, label, tone]) => (
        <div key={label} className={`stat-card ${tone}`}>
          <span className="stat-icon"><Icon name={icon} size={20} /></span>
          <div>
            <div className="stat-value">{value}</div>
            <div className="stat-label">{label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function CardHead({ icon, title, to }) {
  return (
    <header className="card-header">
      <h3 className="card-title"><Icon name={icon} size={20} /> {title}</h3>
      {to && <Link to={to} className="view-all">View All <Icon name="arrowRight" size={14} /></Link>}
    </header>
  );
}

function QuickActions({ actions }) {
  return (
    <section className="card">
      <header className="card-header"><h3 className="card-title"><Icon name="zap" size={20} /> Quick Actions</h3></header>
      <div className="card-body stack-sm">
        {actions.map(([to, icon, label], i) => (
          <Link key={label} to={to} className={`btn btn-block ${i === 0 ? "btn-primary" : "btn-outline"}`}>
            <Icon name={icon} size={16} /> {label}
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ---------- author / reviewer view ---------- */

function AuthorDashboard() {
  const { user } = useAuth();
  const { data, loading, error } = useAsync(async () => {
    const [mine, pending, notifications] = await Promise.all([
      manuscriptsApi.mine({ page_size: 100 }),
      reviewsApi.myInvitations({ status: "pending", page_size: 5 }),
      // Announcements still work if notifications can't be loaded.
      notificationsApi.list({ unread_only: true, page_size: 3 }).catch(() => ({ items: [] })),
    ]);
    return { mine: mine.items, pending, notifications: notifications.items };
  }, []);

  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;

  const { mine, pending, notifications } = data;
  const recent = [...mine].sort(byNewest).slice(0, 5);
  // Only the submitting author can act on revisions and drafts (co-authored manuscripts are read-only).
  const own = mine.filter((m) => m.submitter_id === user?.id);
  const revisions = own.filter((m) => m.status === "revision_requested");
  const drafts = own.filter((m) => m.status === "draft");
  const notes = [
    ...notifications.map((n) => [n.entity_type === "manuscript" && n.entity_id ? `/manuscripts/${n.entity_id}` : "/notifications", `${n.title}: ${n.body}`]),
    ...pending.items.map((inv) => [`/reviews/${inv.id}`, `Review invitation: “${inv.manuscript_title}” — due ${formatDate(inv.due_at, false)}.`]),
    ...revisions.map((m) => [`/manuscripts/${m.id}`, `Revision requested for “${m.title}”.`]),
    ...drafts.map((m) => [`/manuscripts/${m.id}`, `Draft “${m.title}” has not been submitted yet.`]),
  ].slice(0, 5);

  return (
    <div className="page">
      <section className="welcome-banner">
        <div>
          <h1>Welcome to the<br />Journal Publishing System</h1>
          <p>Submit, track and publish your academic articles in one place.</p>
        </div>
        <BookIllustration className="banner-illus" />
      </section>

      <StatCards stats={countStats(mine)} totalLabel="My Submissions" />

      <div className="dash-grid">
        <section className="card">
          <CardHead icon="file" title="Recent Submissions" to="/manuscripts" />
          {recent.length === 0 ? (
            <Empty>You have not submitted any articles yet.</Empty>
          ) : (
            <table className="table soft">
              <thead><tr><th>Title</th><th>Submission Date</th><th>Status</th></tr></thead>
              <tbody>
                {recent.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <Link to={`/manuscripts/${m.id}`} className="row-link">{m.title}</Link>
                      {(m.doi || ["accepted", "production"].includes(m.status)) && <div className="small"><DoiDisplay doi={m.doi} status={m.status} compact /></div>}
                    </td>
                    <td className="nowrap">{m.submitted_at ? formatDate(m.submitted_at, false) : "Not submitted"}</td>
                    <td><StatusBadge status={m.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <div className="side-col">
          <QuickActions
            actions={[
              ["/manuscripts/new", "plus", "Submit New Article"],
              ["/journals", "book", "Browse Journals"],
            ]}
          />
          <section className="card">
            <header className="card-header"><h3 className="card-title"><Icon name="megaphone" size={20} /> Announcements</h3></header>
            <div className="card-body">
              {notes.length === 0 ? (
                <p className="muted small">No new announcements. You're all caught up.</p>
              ) : (
                <ul className="bullet-list">
                  {notes.map(([to, text], i) => (
                    <li key={i}><Link to={to}>{text}</Link></li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ---------- editor view ---------- */

const ACTIVITY_TEXT = {
  submitted: "A new submission was received.",
  desk_review: "A submission entered desk review.",
  under_review: "A submission was sent to peer review.",
  revision_requested: "A revision was requested.",
  accepted: "An article was accepted.",
  production: "An article moved to production.",
  published: "An article was published.",
  rejected: "A submission was rejected.",
  withdrawn: "A submission was withdrawn.",
};

function EditorDashboard() {
  const { editorJournals } = useAuth();
  const roleLabel = useRoleLabel();
  const ids = editorJournals.map((j) => j.id);

  const { data, loading, error } = useAsync(async () => {
    const pages = await Promise.all(ids.map((id) => journalsApi.manuscripts(id, { page_size: 100 })));
    const seen = new Map();
    pages.flatMap((p) => p.items).forEach((m) => seen.set(m.id, m));
    return [...seen.values()];
  }, [ids.join(",")]);

  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;

  const items = data.filter((m) => m.status !== "draft");
  const recent = [...items].sort(byNewest).slice(0, 6);
  const activity = [...items]
    .filter((m) => m.stage_entered_at)
    .sort((a, b) => parseDate(b.stage_entered_at) - parseDate(a.stage_entered_at))
    .slice(0, 5);
  const queue = `/editorial/${ids[0]}`;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Welcome, {roleLabel}!</h1>
          <p className="muted">Manage submissions, reviews and publications from your dashboard.</p>
        </div>
      </header>

      <div className="dash-grid">
        <StatCards stats={countStats(items)} totalLabel="Total Submissions" compact />
        <QuickActions
          actions={[
            ["/manuscripts/new", "plus", "New Submission"],
            [queue, "users", "Assign Reviewer"],
            [queue, "checkCircle", "Make Decision"],
          ]}
        />

        <section className="card">
          <CardHead icon="file" title="Recent Submissions" to={queue} />
          {recent.length === 0 ? (
            <Empty>No submissions in your journals yet.</Empty>
          ) : (
            <div className="table-wrap">
              <table className="table soft">
                <thead><tr><th>#</th><th>Title</th><th>Author</th><th>Date</th><th>Status</th></tr></thead>
                <tbody>
                  {recent.map((m, i) => (
                    <tr key={m.id}>
                      <td className="muted">{i + 1}</td>
                      <td><Link to={`/manuscripts/${m.id}`} className="row-link">{m.title}</Link></td>
                      <td className="nowrap">{authorOf(m)}</td>
                      <td className="nowrap">{formatDate(sortDate(m), false)}</td>
                      <td><StatusBadge status={m.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <header className="card-header"><h3 className="card-title"><Icon name="clock" size={20} /> Recent Activity</h3></header>
          <div className="card-body">
            {activity.length === 0 ? (
              <p className="muted small">No activity yet.</p>
            ) : (
              <ul className="activity">
                {activity.map((m) => (
                  <li key={m.id}>
                    <Link to={`/manuscripts/${m.id}`}>{ACTIVITY_TEXT[m.status] || humanize(m.status)}</Link>
                    <div className="muted small clamp-1">{m.title}</div>
                    <div className="muted small">{timeAgo(m.stage_entered_at)}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { editorJournals } = useAuth();
  return editorJournals.length > 0 ? <EditorDashboard /> : <AuthorDashboard />;
}
