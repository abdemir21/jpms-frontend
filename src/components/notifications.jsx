import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { notificationsApi, reviewsApi } from "../api/endpoints";
import { formatDate } from "./ui";
import Icon from "./icons";

/**
 * Where a notification should take the user. The backend sends entity_type
 * "manuscript" or "review_invitation" with an entity_id.
 * A review invitation opens the reviewer's invitation page for the invited reviewer,
 * and the manuscript page for editors (e.g. "invitation answered").
 */
export async function notificationTarget(n, userId) {
  if (n.entity_type === "manuscript" && n.entity_id) return `/manuscripts/${n.entity_id}`;
  if (n.entity_type === "editor_invitation") return "/editor-invitations";
  if (n.entity_type === "plagiarism_report" && n.entity_id) return null; // shown on the manuscript's Plagiarism tab
  if (n.entity_type === "review_invitation" && n.entity_id) {
    try {
      const inv = await reviewsApi.getInvitation(n.entity_id);
      return inv.reviewer_id === userId ? `/reviews/${inv.id}` : `/manuscripts/${inv.manuscript_id}`;
    } catch {
      return null; // e.g. no longer accessible
    }
  }
  return null;
}

/**
 * Read state changes in one place (bell or /notifications page) are announced with a window event,
 * so the other one refreshes right away instead of waiting for a route change or the 60 s poll.
 */
export const NOTIFICATIONS_CHANGED = "jpms:notifications-changed";
export const announceNotificationsChanged = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));

/** Calls `handler` whenever notifications were marked read anywhere in the app. */
export function useNotificationsChanged(handler) {
  useEffect(() => {
    window.addEventListener(NOTIFICATIONS_CHANGED, handler);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED, handler);
  }, [handler]);
}

/** Opens a notification: marks it read (listeners refresh via the event), then navigates to the related page if there is one. */
export function useOpenNotification(userId) {
  const navigate = useNavigate();
  return useCallback(
    async (n) => {
      if (!n.is_read) {
        try {
          await notificationsApi.read(n.id);
          announceNotificationsChanged();
        } catch {
          /* still try to open it */
        }
      }
      const to = await notificationTarget(n, userId);
      if (to) navigate(to);
    },
    [navigate, userId]
  );
}

export function NotificationItem({ n, onOpen, compact = false }) {
  return (
    <li className={`notif ${n.is_read ? "" : "unread"}`}>
      <button type="button" onClick={() => onOpen(n)}>
        <span className="notif-dot" aria-hidden="true" />
        <span className="grow">
          <span className="notif-title">{n.title}</span>
          <span className={`notif-body ${compact ? "clamp-2" : ""}`}>{n.body}</span>
          <span className="muted small">{formatDate(n.created_at)}</span>
        </span>
      </button>
    </li>
  );
}

/** Top-bar bell with unread count and a dropdown of the latest notifications. */
export function NotificationBell({ userId }) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const ref = useRef(null);

  const load = useCallback(() => {
    notificationsApi
      .list({ page_size: 6 })
      .then((d) => {
        setData(d);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);

  // Refresh on every page change and once a minute.
  useEffect(() => {
    load();
    setOpen(false);
  }, [location.pathname, load]);
  useEffect(() => {
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useNotificationsChanged(load);
  const openItem = useOpenNotification(userId);
  const unread = data?.unread_count || 0;

  const readAll = async () => {
    try {
      await notificationsApi.readAll();
    } finally {
      announceNotificationsChanged(); // refreshes this bell and an open /notifications page
    }
  };

  return (
    <div className="notif-menu" ref={ref}>
      <button
        className="icon-btn bell"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={unread ? `${unread} unread notifications` : "Notifications"}
        title="Notifications"
      >
        <Icon name="bell" size={20} />
        {unread > 0 && <span className="bell-count">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="dropdown notif-dropdown">
          <div className="notif-head">
            <strong>Notifications</strong>
            {unread > 0 && <button className="link-btn small" onClick={readAll}>Mark all as read</button>}
          </div>
          {failed ? (
            <p className="muted small notif-empty">Notifications could not be loaded.</p>
          ) : !data ? (
            <p className="muted small notif-empty">Loading…</p>
          ) : data.items.length === 0 ? (
            <p className="muted small notif-empty">You have no notifications yet.</p>
          ) : (
            <ul className="notif-list">
              {data.items.map((n) => <NotificationItem key={n.id} n={n} onOpen={openItem} compact />)}
            </ul>
          )}
          <Link to="/notifications" className="notif-all">View all notifications</Link>
        </div>
      )}
    </div>
  );
}
