// Ranked reviewer / editor candidates ([FE] 36) from
// GET /manuscripts/{id}/recommended-reviewers|editors?include_conflicted=true, merged with the journal
// member list so nobody disappears from the picker. Soft warnings (shared affiliation, prior co-authorship,
// availability, quotas) can be overridden by a human; hard conflicts are blocked as the backend does (409).
// Editor invitations are stricter: the backend rejects every COI flag there (blockAllCoi).

/** Readable text for coi_flags / disqualification_reasons sent by the backend. */
export const WARNING_LABELS = {
  self_author_or_coauthor: "author or co-author of this manuscript",
  shared_affiliation: "shared affiliation with an author",
  prior_coauthorship: "prior co-authorship with an author",
  unavailable: "marked as unavailable",
  active_review_capacity_reached: "active review capacity reached",
  annual_review_quota_reached: "annual review quota reached",
  active_edit_capacity_reached: "active editing capacity reached",
  annual_edit_quota_reached: "annual editing quota reached",
};

export const warningLabel = (reason) => {
  const key = reason.replace(/^coi:/, "");
  return WARNING_LABELS[key] || key.replace(/_/g, " ");
};

/**
 * @param recommendations backend items (or null if they could not be loaded)
 * @param members journal members {user_id, role, user} (or null)
 * @param hardConflict (user) => reason string | null — conflicts that are never allowed
 * @param blockAllCoi block every COI flag instead of allowing an override (editor invitations)
 * Returns candidates in display order with { group, warnings, blocked, ... }.
 */
export function buildCandidates({ recommendations, members, hardConflict, blockAllCoi = false }) {
  const out = [];
  const seen = new Set();
  (recommendations || []).forEach((r) => {
    seen.add(r.user_id);
    const user = { id: r.user_id, email: r.email };
    const authorFlag = r.coi_flags.includes("self_author_or_coauthor");
    const coiBlock = blockAllCoi && r.coi_flags.length ? `conflict of interest: ${r.coi_flags.map(warningLabel).join(", ")}` : null;
    const blocked = authorFlag ? "author (conflict of interest)" : hardConflict(user) || coiBlock;
    const warnings = r.disqualification_reasons.filter((x) => x !== "coi:self_author_or_coauthor").map(warningLabel);
    out.push({
      user_id: r.user_id,
      full_name: r.full_name,
      affiliation: r.affiliation,
      score: r.final_score,
      matched_keywords: r.matched_keywords,
      active_load: r.active_load,
      max_active_load: r.max_active_load,
      quota_remaining: r.quota_remaining,
      annual_quota: r.annual_quota,
      avg_response_days: r.avg_response_days,
      completion_rate: r.completion_rate,
      explanation: r.explanation,
      warnings,
      blocked,
      group: blocked ? "blocked" : warnings.length ? "warning" : "recommended",
    });
  });
  (members || []).forEach((m) => {
    if (seen.has(m.user_id)) return;
    seen.add(m.user_id);
    const user = { id: m.user_id, email: m.user.email };
    const blocked = hardConflict(user);
    out.push({
      user_id: m.user_id,
      full_name: m.user.full_name,
      affiliation: m.user.affiliation,
      role: m.role,
      score: null,
      warnings: [],
      blocked,
      group: blocked ? "blocked" : "other",
    });
  });
  return out;
}

const GROUPS = [
  ["recommended", "Recommended (best match first)"],
  ["warning", "Check before choosing (potential conflict or capacity)"],
  ["other", "Other members"],
  ["blocked", "Not allowed"],
];

const pct = (x) => `${Math.round(x * 100)}%`;

function optionText(c, extra) {
  let text = c.full_name;
  if (c.affiliation) text += ` (${c.affiliation})`;
  if (extra) text += ` — ${extra}`;
  if (c.score != null) text += ` — ${pct(c.score)} match`;
  if (c.blocked) text += ` — ${c.blocked}`;
  else if (c.warnings.length) text += ` — ⚠ ${c.warnings.join(", ")}`;
  return text;
}

/** <select> with option groups; `extraLabel(c)` adds e.g. the role, `disabledReason(c)` e.g. "already invited". */
export function CandidateSelect({ candidates, value, onChange, placeholder, extraLabel, disabledReason, ariaLabel }) {
  const hasScores = candidates?.some((c) => c.score != null);
  return (
    <select required value={value} onChange={(e) => onChange(e.target.value)} disabled={!candidates} aria-label={ariaLabel}>
      <option value="">{candidates ? placeholder : "Loading…"}</option>
      {GROUPS.map(([key, label]) => {
        const items = (candidates || []).filter((c) => c.group === key);
        if (!items.length) return null;
        const options = items.map((c) => {
          const reason = !c.blocked && disabledReason?.(c);
          return (
            <option key={c.user_id} value={c.user_id} disabled={!!c.blocked || !!reason}>
              {optionText(c, extraLabel?.(c))}
              {reason ? ` — ${reason}` : ""}
            </option>
          );
        });
        // Without recommendations everything is "other": no group heading needed.
        return hasScores ? <optgroup key={key} label={label}>{options}</optgroup> : options;
      })}
    </select>
  );
}

/** Score breakdown and warnings for the selected candidate, plus the override checkbox for warnings. */
export function CandidateDetails({ candidate: c, confirmed, onConfirm, noun }) {
  if (!c) return null;
  return (
    <div className="stack-sm">
      {c.score != null && (
        <div className="muted small">
          Match {pct(c.score)}
          {c.matched_keywords?.length ? ` · keywords: ${c.matched_keywords.join(", ")}` : ""}
          {` · active load ${c.active_load}/${c.max_active_load} · quota left ${c.quota_remaining}/${c.annual_quota}`}
          {c.avg_response_days != null ? ` · avg. response ${c.avg_response_days.toFixed(1)} days` : ""}
          {c.completion_rate != null ? ` · completion ${pct(c.completion_rate)}` : ""}
        </div>
      )}
      {c.warnings.length > 0 && (
        <div className="alert alert-warn small" role="alert">
          <strong>Potential conflict of interest / capacity warning:</strong>
          <ul>
            {c.warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
          Automatic invitations skip this {noun}. You can still choose them manually if you have checked that the conflict does not apply.
          <label className="checkbox">
            <input type="checkbox" required checked={confirmed} onChange={(e) => onConfirm(e.target.checked)} /> I have checked this and still want to choose this {noun}.
          </label>
        </div>
      )}
    </div>
  );
}
