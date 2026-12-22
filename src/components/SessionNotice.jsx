import { useAuth } from "../auth/AuthContext";

/** Shown after another browser tab logged out or switched the account (SCRUM-119). */
export function SessionNotice() {
  const auth = useAuth();
  if (!auth?.sessionNotice) return null;
  return (
    <div className="alert alert-warn" role="status">
      <div className="alert-row">
        <span>{auth.sessionNotice}</span>
        <button className="btn-icon" onClick={auth.dismissSessionNotice} aria-label="Dismiss">
          ×
        </button>
      </div>
    </div>
  );
}
