import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { journalsApi, manuscriptsApi, reviewsApi } from "../api/endpoints";
import { Card, Empty, ErrorAlert, Loading, StatusBadge, formatDate, useAsync } from "../components/ui";

export default function Dashboard() {
  const { user, editorJournals, isAdmin } = useAuth();

  const { data, loading, error } = useAsync(async () => {
    const [mine, pendingInv, activeInv, ...queues] = await Promise.all([
      manuscriptsApi.mine({ page_size: 5 }),
      reviewsApi.myInvitations({ status: "pending", page_size: 5 }),
      reviewsApi.myInvitations({ status: "accepted", page_size: 5 }),
      ...editorJournals.map((j) => journalsApi.manuscripts(j.id, { page_size: 100 }).then((r) => ({ journal: j, ...r }))),
    ]);
    return { mine, pendingInv, activeInv, queues };
  }, [editorJournals.map((j) => j.id).join(",")]);

  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;

  const { mine, pendingInv, activeInv, queues } = data;
  const needsAction = (m) => ["submitted", "desk_review", "under_review"].includes(m.status);
  const editorialAction = queues.flatMap((q) => q.items.filter(needsAction));

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Welcome, {user.full_name}</h1>
          <p className="muted">{user.affiliation || "Here is what needs your attention."}</p>
        </div>
        <Link to="/manuscripts/new" className="btn btn-primary">+ New submission</Link>
      </header>

      <div className="stats">
        <div className="stat"><div className="stat-value">{mine.total}</div><div className="stat-label">My submissions</div></div>
        <div className="stat"><div className="stat-value">{pendingInv.total}</div><div className="stat-label">Pending review invitations</div></div>
        <div className="stat"><div className="stat-value">{activeInv.total}</div><div className="stat-label">Reviews in progress</div></div>
        {editorJournals.length > 0 && (
          <div className="stat"><div className="stat-value">{editorialAction.length}</div><div className="stat-label">Editorial items to handle</div></div>
        )}
      </div>

      <div className="grid-2">
        <Card title="Recent submissions" actions={<Link to="/manuscripts">View all</Link>}>
          {mine.items.length === 0 ? (
            <Empty>You have not submitted any manuscripts yet.</Empty>
          ) : (
            <ul className="list">
              {mine.items.map((m) => (
                <li key={m.id}>
                  <Link to={`/manuscripts/${m.id}`} className="list-title">{m.title}</Link>
                  <div className="list-meta"><StatusBadge status={m.status} /> <span className="muted small">Updated {formatDate(m.updated_at)}</span></div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Review invitations" actions={<Link to="/reviews">View all</Link>}>
          {pendingInv.items.length + activeInv.items.length === 0 ? (
            <Empty>No open review invitations.</Empty>
          ) : (
            <ul className="list">
              {[...pendingInv.items, ...activeInv.items].map((inv) => (
                <li key={inv.id}>
                  <Link to={`/reviews/${inv.id}`} className="list-title">{inv.manuscript_title}</Link>
                  <div className="list-meta"><StatusBadge status={inv.status} /> <span className="muted small">Due {formatDate(inv.due_at, false)} · Round {inv.review_round}</span></div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {editorJournals.length > 0 && (
          <Card title={isAdmin ? "Editorial items (all journals)" : "Editorial items"} className="span-2">
            {editorialAction.length === 0 ? (
              <Empty>Nothing waiting in your editorial queues.</Empty>
            ) : (
              <table className="table">
                <thead><tr><th>Manuscript</th><th>Journal</th><th>Status</th><th>In stage since</th></tr></thead>
                <tbody>
                  {queues.flatMap((q) =>
                    q.items.filter(needsAction).map((m) => (
                      <tr key={m.id}>
                        <td><Link to={`/manuscripts/${m.id}`}>{m.title}</Link></td>
                        <td>{q.journal.title}</td>
                        <td><StatusBadge status={m.status} /></td>
                        <td>{formatDate(m.stage_entered_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
