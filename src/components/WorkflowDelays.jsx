import { useState } from "react";
import { Link } from "react-router-dom";
import { automationApi, journalsApi } from "../api/endpoints";
import { ErrorAlert, Loading, SuccessAlert, useAsync } from "./ui";

// [FE] 38: SLA workflow delays (backend 10c). Warning = at least 75% of the SLA used, overdue = past the SLA.
// Chief Editors see the whole journal and can run the automation sweep; Handling Editors see their own manuscripts.

const STAGE_LABELS = {
  submitted: "Waiting for editor",
  desk_review: "Desk review",
  under_review: "Under review",
  revision_requested: "Author revision",
  editor_invitation_pending: "Editor invitation not answered",
  review_invitation_pending: "Review invitation not answered",
  review_in_progress: "Review in progress",
  decision_pending: "Decision pending",
};

const ACTION_LABELS = {
  send_reminder: "Send a reminder",
  send_author_reminder: "Remind the author",
  reassign_reviewer: "Reassign the reviewer",
  reassign_editor: "Reassign the editor",
  assign_editor: "Assign an editor",
  invite_additional_reviewer: "Invite another reviewer",
  issue_decision: "Make a decision",
  expire_and_reassign_editor: "Expire and offer to the next editor",
  expire_and_reassign_reviewer: "Expire and invite the next reviewer",
};

const label = (map, key) => map[key] || key.replace(/_/g, " ");

const SWEEP_FIELDS = [
  ["reminders_sent", "reminders sent"],
  ["editor_invitations_expired", "editor invitations expired"],
  ["editor_reassignments_created", "editors re-invited"],
  ["review_invitations_expired", "review invitations expired"],
  ["reviewer_reassignments_created", "reviewers re-invited"],
  ["escalations_sent", "escalations sent"],
];

export function sweepSummary(r) {
  const parts = SWEEP_FIELDS.filter(([k]) => r[k] > 0).map(([k, text]) => `${r[k]} ${text}`);
  return parts.length ? `Sweep finished: ${parts.join(", ")}.` : "Sweep finished: nothing needed attention.";
}

export default function WorkflowDelays({ journalId, isChief, onSweep }) {
  const [severity, setSeverity] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [sweepError, setSweepError] = useState(null);
  const { data, loading, error, reload } = useAsync(() => journalsApi.workflowDelays(journalId, { severity: severity || undefined }), [journalId, severity]);

  const runSweep = async () => {
    setBusy(true);
    setSweepError(null);
    setMessage(null);
    try {
      const r = await automationApi.runSweep({ journal_id: journalId });
      setMessage(sweepSummary(r));
      await reload();
      onSweep?.();
    } catch (e) {
      setSweepError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <header className="card-header">
        <div>
          <h3>Workflow delays</h3>
          <p className="muted small">
            {isChief ? "Manuscripts and invitations in this journal" : "Your manuscripts"} that used at least 75% of their deadline.
          </p>
        </div>
        <div className="row wrap">
          {data && (
            <>
              <span className="badge badge-revision_requested">{data.total_warnings} warning{data.total_warnings === 1 ? "" : "s"}</span>
              <span className="badge badge-rejected">{data.total_overdue} overdue</span>
            </>
          )}
          <select value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Delay severity">
            <option value="">All</option>
            <option value="warning">Warnings</option>
            <option value="overdue">Overdue</option>
          </select>
          {isChief && (
            <button className="btn btn-small" onClick={runSweep} disabled={busy} title="Send reminders, expire overdue invitations and invite the next suitable editor or reviewer">
              {busy ? "Running…" : "Run sweep now"}
            </button>
          )}
        </div>
      </header>
      <div className="card-body">
        <SuccessAlert message={message} onClose={() => setMessage(null)} />
        <ErrorAlert error={error || sweepError} onClose={() => setSweepError(null)} />
        {loading && !data ? (
          <Loading />
        ) : !data ? null : data.items.length === 0 ? (
          <p className="muted small">Nothing is late. 🎉</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Manuscript</th><th>Waiting on</th><th>Who</th><th>Time</th><th>Suggested</th></tr>
            </thead>
            <tbody>
              {data.items.map((d) => (
                <tr key={`${d.target_type}-${d.target_id}`}>
                  <td><Link to={`/manuscripts/${d.manuscript_id}`}>{d.manuscript_title}</Link></td>
                  <td>
                    {label(STAGE_LABELS, d.stage_or_status)}{" "}
                    <span className={`badge ${d.severity === "overdue" ? "badge-rejected" : "badge-revision_requested"}`}>{d.severity === "overdue" ? "Overdue" : "Warning"}</span>
                  </td>
                  <td>{d.assignee_name || "—"}</td>
                  <td className={d.severity === "overdue" ? "text-danger" : ""}>
                    {d.days_elapsed.toFixed(1)} / {d.sla_days} days{d.days_overdue > 0 ? ` (${d.days_overdue.toFixed(1)} late)` : ""}
                  </td>
                  <td className="small">{d.suggested_actions.map((a) => label(ACTION_LABELS, a)).join(" · ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
