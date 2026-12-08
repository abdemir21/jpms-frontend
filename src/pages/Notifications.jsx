import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { notificationsApi } from "../api/endpoints";
import { Empty, ErrorAlert, Loading, Pagination, SuccessAlert, useAsync } from "../components/ui";
import { NotificationItem, announceNotificationsChanged, useNotificationsChanged, useOpenNotification } from "../components/notifications";

const PAGE_SIZE = 20;

export default function Notifications() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [message, setMessage] = useState(null);
  const [actionError, setActionError] = useState(null);
  const { data, loading, error, reload } = useAsync(
    () => notificationsApi.list({ page, page_size: PAGE_SIZE, unread_only: unreadOnly }),
    [page, unreadOnly]
  );
  useNotificationsChanged(reload);
  const open = useOpenNotification(user.id);

  const readAll = async () => {
    setActionError(null);
    try {
      const r = await notificationsApi.readAll();
      setMessage(r.updated_count ? `${r.updated_count} notification${r.updated_count > 1 ? "s" : ""} marked as read.` : "Everything was already read.");
      announceNotificationsChanged(); // reloads this page and the bell
    } catch (e) {
      setActionError(e);
    }
  };

  return (
    <div className="page narrow">
      <header className="page-header">
        <div>
          <h1>Notifications</h1>
          <p className="muted">Updates about your submissions, review invitations and editorial work.</p>
        </div>
        <button className="btn" onClick={readAll} disabled={!data?.unread_count}>Mark all as read</button>
      </header>
      <div className="tabs">
        <button className={!unreadOnly ? "active" : ""} onClick={() => { setUnreadOnly(false); setPage(1); }}>All</button>
        <button className={unreadOnly ? "active" : ""} onClick={() => { setUnreadOnly(true); setPage(1); }}>
          Unread{data?.unread_count ? ` (${data.unread_count})` : ""}
        </button>
      </div>
      <SuccessAlert message={message} onClose={() => setMessage(null)} />
      <ErrorAlert error={error || actionError} onClose={() => setActionError(null)} />
      {loading ? (
        <Loading />
      ) : !data ? null : data.items.length === 0 ? (
        <Empty>{unreadOnly ? "No unread notifications." : "You have no notifications yet."}</Empty>
      ) : (
        <div className="card">
          <ul className="notif-list page-list">
            {data.items.map((n) => <NotificationItem key={n.id} n={n} onOpen={open} />)}
          </ul>
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />
        </div>
      )}
    </div>
  );
}
