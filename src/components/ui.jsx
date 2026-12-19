import { useCallback, useEffect, useState } from "react";

/* ---------- formatting & labels ---------- */

export const STATUS_LABELS = {
  draft: "Draft",
  submitted: "Submitted",
  desk_review: "Desk review",
  under_review: "Under review",
  revision_requested: "Revision requested",
  accepted: "Accepted",
  production: "Production",
  published: "Published",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  // invitations
  pending: "Pending",
  declined: "Declined",
  completed: "Completed",
  expired: "Expired",
  cancelled: "Cancelled",
  // plagiarism reports
  clean: "Clean",
  flagged: "Flagged",
  high_similarity: "High similarity",
  // technical checks
  passed: "Passed",
  failed: "Failed",
  // reference validation
  warnings: "Warnings",
  issues_found: "Issues found",
  // APC invoices
  paid: "Paid",
  waived: "Waived",
  refunded: "Refunded",
};

export const RECOMMENDATION_LABELS = {
  accept: "Accept",
  minor_revision: "Minor revision",
  major_revision: "Major revision",
  reject: "Reject",
};

export const ROLE_LABELS = {
  chief_editor: "Chief Editor",
  handling_editor: "Handling Editor",
  reviewer: "Reviewer",
  author: "Author",
};

export const ANONYMITY_LABELS = {
  double_anonymous: "Double-anonymous",
  single_anonymous: "Single-anonymous",
  open: "Open review",
};

export const humanize = (v) => STATUS_LABELS[v] || RECOMMENDATION_LABELS[v] || ROLE_LABELS[v] || ANONYMITY_LABELS[v] || v;

// Backend returns ISO timestamps. SQLite gives naive ones (meaning UTC), while PostgreSQL
// adds an offset such as "+00:00". Only append "Z" when there is no zone, otherwise the date is invalid.
export function parseDate(value) {
  if (!value) return null;
  return new Date(/(?:[zZ]|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`);
}

export function formatDate(value, withTime = true) {
  const d = parseDate(value);
  if (!d) return "—";
  return withTime ? d.toLocaleString() : d.toLocaleDateString();
}

/** APC amounts are stored in cents: 150000, "EUR" -> "1,500.00 EUR". */
export const formatMoney = (cents, currency = "USD") =>
  `${((cents || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

export const formatBytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/* ---------- data hook ---------- */

export function useAsync(fn, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await run());
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [run]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, error, loading, reload, setData };
}

/* ---------- components ---------- */

/** [FE] 49: DOI as a doi.org link with a copy button; "DOI pending" until the article is published. */
export function DoiDisplay({ doi, status, compact = false }) {
  const [copied, setCopied] = useState(false);
  if (!doi) {
    if (!["accepted", "production"].includes(status)) return null;
    return <span className="pill pill-muted small" title="The DOI is assigned when the article is published">DOI pending</span>;
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`https://doi.org/${doi}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <span className="row wrap doi">
      <a href={`https://doi.org/${doi}`} target="_blank" rel="noreferrer">{compact ? `doi:${doi}` : `https://doi.org/${doi}`}</a>
      {!compact && <button type="button" className="btn btn-small btn-ghost" onClick={copy}>{copied ? "Copied ✓" : "Copy"}</button>}
    </span>
  );
}

export function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{humanize(status)}</span>;
}

/** Accept quality gates: min_reviewers has required/actual; plagiarism_check has a reason and report status. */
function describeGateViolation(v) {
  if (v.gate === "plagiarism_check") {
    if (v.reason === "plagiarism_report_missing") return `Plagiarism check required: run a plagiarism check on version ${v.version_number} before accepting.`;
    if (v.reason === "high_similarity_detected")
      return `Plagiarism check: the latest report for version ${v.version_number} shows high similarity (${Number(v.similarity_score).toFixed(1)}%).`;
    return `Plagiarism check gate: ${v.reason}`;
  }
  return (
    <>
      Gate <code>{v.gate}</code>: required {v.required}, actual {v.actual}
      {v.review_round != null && ` (round ${v.review_round})`}
    </>
  );
}

/** Plain-language text for errors a user can fix themselves (PDF preflight, ORCID). */
export const FRIENDLY_ERRORS = {
  invalid_pdf_signature: ["This file is not a PDF.", "Choose a file that ends in .pdf."],
  invalid_pdf_structure: ["This PDF is damaged and cannot be opened.", "Export or save it as PDF again from your editor, then upload the new file."],
  unextractable_pdf_text: [
    "No text could be read from this PDF.",
    "It is probably a scanned document (images only) or has almost no text. Upload a PDF exported from your editor, so the text can be selected.",
  ],
  file_too_large: ["This file is larger than 20 MB.", "Compress the PDF or remove large images, then try again."],
  empty_file: ["This file is empty.", "Choose the PDF again."],
  invalid_orcid: ["This ORCID iD is not valid.", "An ORCID iD has 16 characters, for example 0000-0002-1825-0097. Check for typing errors."],
  technical_check_failed: ["The technical check has not passed for the current PDF version.", "See the Technical check tab for the rules that failed."],
  invalid_file_type: ["This file type is not accepted.", "Upload a PDF file."],
  rate_limit_exceeded: ["Too many attempts.", "Please wait a moment before trying again."],
  token_revoked: ["Your session has ended.", "Please log in again."],
  email_not_verified: ["Your email address is not verified yet.", "Open the verification email (or ask for a new one on your Profile page), then try again."],
  invalid_password_reset_token: ["This reset code is not valid.", "Check that you copied the whole code from the email, or ask for a new one."],
  password_reset_token_already_used: ["This reset code was already used.", "Ask for a new reset email if you still need to change your password."],
  password_reset_token_expired: ["This reset code has expired.", "Reset codes are valid for 30 minutes. Ask for a new one."],
  invalid_email_verification_token: ["This verification code is not valid.", "Check that you copied the whole code from the email, or send a new one from your Profile page."],
  email_verification_token_already_used: ["This verification code was already used.", "Your email may already be verified. Check your Profile page."],
  email_verification_token_expired: ["This verification code has expired.", "Send a new one from your Profile page."],
  issue_required_for_publication: ["Choose an issue first.", "An article must be placed in an issue before it can be published."],
  issue_journal_mismatch: ["This issue belongs to another journal.", "Choose an issue of this manuscript's journal."],
  issue_has_published_articles: ["This issue already has published articles.", "A published issue with articles cannot go back to draft."],
  apc_payment_required: ["The article processing charge (APC) is not paid yet.", "The author must pay or get a waiver first. A Chief Editor can publish anyway by giving an override reason."],
  manuscript_not_in_production: ["This manuscript is not in production.", "Start production before changing production details or publishing."],
  duplicate_volume_number: ["A volume with this number already exists.", "Choose another volume number."],
  duplicate_issue_number: ["An issue with this number already exists in this volume.", "Choose another issue number."],
  duplicate_doi: ["This DOI is already in use.", "Check the journal's DOI prefix in Settings."],
  volume_not_found: ["This volume was not found.", "Reload the page and try again."],
  issue_not_found: ["This issue was not found.", "Reload the page and try again."],
  article_not_found: ["This article was not found.", "It may not be published yet."],
};

/** "Please wait 42 seconds" for 429 responses (details.retry_after_seconds). */
export function retryHint(error) {
  const secs = error?.details?.retry_after_seconds;
  return error?.code === "rate_limit_exceeded" && secs ? `Please wait ${secs} second${secs === 1 ? "" : "s"} before trying again.` : null;
}

export function ErrorAlert({ error, onClose }) {
  if (!error) return null;
  const friendly = FRIENDLY_ERRORS[error.code];
  let extra = null;
  if (error.code === "validation_error" && Array.isArray(error.details)) {
    extra = (
      <ul>
        {error.details.map((d, i) => (
          <li key={i}>
            <code>{(d.loc || []).filter((x) => x !== "body").join(".")}</code>: {d.msg}
          </li>
        ))}
      </ul>
    );
  } else if (error.details?.violations) {
    extra = (
      <ul>
        {error.details.violations.map((v, i) => (
          <li key={i}>{describeGateViolation(v)}</li>
        ))}
      </ul>
    );
  }
  return (
    <div className="alert alert-error" role="alert">
      <div className="alert-row">
        <div>
          <strong>{friendly ? friendly[0] : error.message}</strong>
          {friendly ? <div className="small">{retryHint(error) || friendly[1]}</div> : error.code && <span className="muted small"> ({error.code})</span>}
        </div>
        {onClose && (
          <button className="btn-icon" onClick={onClose} aria-label="Dismiss">
            ×
          </button>
        )}
      </div>
      {extra}
    </div>
  );
}

export function SuccessAlert({ message, onClose }) {
  if (!message) return null;
  return (
    <div className="alert alert-success">
      <div className="alert-row">
        <span>{message}</span>
        {onClose && (
          <button className="btn-icon" onClick={onClose} aria-label="Dismiss">
            ×
          </button>
        )}
      </div>
    </div>
  );
}

export function Loading({ label = "Loading…" }) {
  return (
    <div className="loading">
      <span className="spinner" /> {label}
    </div>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

export function Card({ title, actions, children, className = "" }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-header">
          {title && <h3>{title}</h3>}
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      <div className="card-body">{children}</div>
    </section>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Pagination({ page, pageSize, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <div className="pagination">
      <button className="btn btn-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        ← Prev
      </button>
      <span className="muted">
        Page {page} of {pages} · {total} total
      </span>
      <button className="btn btn-ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next →
      </button>
    </div>
  );
}

export function Modal({ title, onClose, children, wide = false }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className={`modal ${wide ? "modal-wide" : ""}`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <header className="modal-header">
          <h3>{title}</h3>
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function KeywordInput({ value, onChange, placeholder = "Type and press Enter" }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (v && !value.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...value, v]);
    setDraft("");
  };
  return (
    <div className="keyword-input">
      {value.map((k) => (
        <span key={k} className="chip">
          {k}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== k))} aria-label={`Remove ${k}`}>
            ×
          </button>
        </span>
      ))}
      <input
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
      />
    </div>
  );
}

/** 1–5 score picker. `label` names the group for screen readers ("Originality: 4 of 5"). */
export function ScoreInput({ value, onChange, label }) {
  return (
    <div className="score-input" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          type="button"
          key={n}
          className={n === value ? "active" : ""}
          aria-pressed={n === value}
          aria-label={label ? `${label}: ${n} of 5` : `${n} of 5`}
          onClick={() => onChange(n)}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
