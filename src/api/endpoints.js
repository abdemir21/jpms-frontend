// One function per backend route (/api/v1): Week 1 core plus the Week 2 additions
// (journal roles, user search, admin journals, notifications, email templates/logs, plagiarism).
import { API_URL, request, downloadFile, fetchBlob } from "./client";

export const authApi = {
  register: (data) => request("/auth/register", { method: "POST", body: data, auth: false }),
  login: (data) => request("/auth/login", { method: "POST", body: data, auth: false }),
  /** Revokes the refresh token on the server (204). */
  logout: (refresh_token) => request("/auth/logout", { method: "POST", body: { refresh_token }, auth: false }),
  /** Always 202 (does not reveal whether the email exists); the token arrives by email. */
  requestPasswordReset: (email) => request("/auth/password-reset/request", { method: "POST", body: { email }, auth: false }),
  confirmPasswordReset: (token, new_password) => request("/auth/password-reset/confirm", { method: "POST", body: { token, new_password }, auth: false }),
  confirmEmailVerification: (token) => request("/auth/email-verification/confirm", { method: "POST", body: { token }, auth: false }),
  resendEmailVerification: () => request("/auth/email-verification/resend", { method: "POST" }),
};

export const usersApi = {
  me: () => request("/users/me"),
  updateMe: (data) => request("/users/me", { method: "PATCH", body: data }),
  /** One row per (journal, role) for active journals; System Admins get only real memberships. */
  journalRoles: () => request("/users/me/journal-roles"),
  /** Chief Editors (of any active journal) and System Admins; q needs at least 2 characters. */
  search: (params) => request("/users/search", { params }),
  /** The signed-in reviewer's workload and response statistics. */
  reviewerStats: () => request("/users/me/reviewer-stats"),
};

export const adminJournalsApi = {
  /** System Admin: all journals, optionally filtered with is_active=true|false. */
  list: (params) => request("/admin/journals", { params }),
};

export const adminEmailLogsApi = {
  list: (params) => request("/admin/email-logs", { params }),
};

export const notificationsApi = {
  /** Returns { items, total, page, page_size, unread_count }. */
  list: (params) => request("/notifications", { params }),
  read: (id) => request(`/notifications/${id}/read`, { method: "POST" }),
  readAll: () => request("/notifications/read-all", { method: "POST" }),
};

export const plagiarismApi = {
  run: (manuscriptId, versionNumber) => request(`/manuscripts/${manuscriptId}/versions/${versionNumber}/plagiarism-checks`, { method: "POST" }),
  listForManuscript: (manuscriptId, params) => request(`/manuscripts/${manuscriptId}/plagiarism-reports`, { params }),
  get: (reportId) => request(`/plagiarism-reports/${reportId}`),
};

export const adminUsersApi = {
  list: (params) => request("/admin/users", { params }),
  get: (id) => request(`/admin/users/${id}`),
  setActive: (id, is_active) => request(`/admin/users/${id}`, { method: "PATCH", body: { is_active } }),
  /** data: any of is_active, is_available, max_active_reviews, max_active_edits, annual_edit_quota, annual_review_quota. */
  update: (id, data) => request(`/admin/users/${id}`, { method: "PATCH", body: data }),
};

export const orcidApi = {
  /** Checks the ORCID checksum (422 invalid_orcid); verified_online is true only if the server may call orcid.org. */
  lookup: (orcid) => {
    // The route cannot take a full https://orcid.org/... link (slashes), so send only the iD itself.
    const id = orcid.trim().match(/\d{4}-?\d{4}-?\d{4}-?\d{3}[\dXx]/)?.[0] ?? orcid.trim();
    return request(`/orcid/${encodeURIComponent(id)}`);
  },
};

export const journalsApi = {
  list: (params) => request("/journals", { params, auth: false }),
  get: (id) => request(`/journals/${id}`, { auth: false }),
  /** Active journals ranked by similarity_percent; data: { title, abstract, keywords }. */
  recommend: (data) => request("/journals/recommend", { method: "POST", body: data }),
  create: (data) => request("/journals", { method: "POST", body: data }),
  update: (id, data) => request(`/journals/${id}`, { method: "PATCH", body: data }),
  getWorkflow: (id) => request(`/journals/${id}/workflow-config`),
  updateWorkflow: (id, data) => request(`/journals/${id}/workflow-config`, { method: "PATCH", body: data }),
  members: (id, params) => request(`/journals/${id}/members`, { params }),
  addMember: (id, data) => request(`/journals/${id}/members`, { method: "POST", body: data }),
  removeMember: (id, membershipId) => request(`/journals/${id}/members/${membershipId}`, { method: "DELETE" }),
  manuscripts: (id, params) => request(`/journals/${id}/manuscripts`, { params }),
  emailTemplates: (id) => request(`/journals/${id}/email-templates`),
  updateEmailTemplate: (id, eventType, data) => request(`/journals/${id}/email-templates/${eventType}`, { method: "PUT", body: data }),
  /** SLA delays: { journal_id, total_warnings, total_overdue, items }; severity = warning | overdue. */
  workflowDelays: (id, params) => request(`/journals/${id}/workflow-delays`, { params }),
  /** Chief Editor / System Admin: submission, decision and engagement figures. */
  analytics: (id, params) => request(`/journals/${id}/analytics`, { params }),
  /** Chief Editor, Handling Editor or System Admin: one row per reviewer of the journal. */
  reviewerStats: (id) => request(`/journals/${id}/reviewer-stats`),
  apcInvoices: (id, params) => request(`/journals/${id}/apc-invoices`, { params }),
};

export const volumesApi = {
  list: (journalId) => request(`/journals/${journalId}/volumes`),
  create: (journalId, data) => request(`/journals/${journalId}/volumes`, { method: "POST", body: data }),
  update: (journalId, volumeId, data) => request(`/journals/${journalId}/volumes/${volumeId}`, { method: "PATCH", body: data }),
  issues: (journalId, volumeId) => request(`/journals/${journalId}/volumes/${volumeId}/issues`),
  createIssue: (journalId, volumeId, data) => request(`/journals/${journalId}/volumes/${volumeId}/issues`, { method: "POST", body: data }),
  /** data: any of number, title, status (draft | published). */
  updateIssue: (journalId, issueId, data) => request(`/journals/${journalId}/issues/${issueId}`, { method: "PATCH", body: data }),
};

/** Open-access reader: no login needed. */
export const publicApi = {
  volumes: (slug) => request(`/public/journals/${slug}/volumes`, { auth: false }),
  issue: (slug, issueId) => request(`/public/journals/${slug}/issues/${issueId}`, { auth: false }),
  /** params: q, journal_slug, year, page, page_size */
  articles: (params) => request("/public/articles", { params, auth: false }),
  article: (id) => request(`/public/articles/${id}`, { auth: false }),
  /** format: bibtex | ris | csl-json; returns the text of the citation. */
  citation: (id, format) => request(`/public/articles/${id}/citation`, { params: { format }, auth: false, raw: true }).then((r) => r.text()),
  htmlUrl: (id) => `${API_URL}/public/articles/${id}/html`,
  pdfUrl: (id) => `${API_URL}/public/articles/${id}/pdf`,
  citationUrl: (id, format) => `${API_URL}/public/articles/${id}/citation?format=${format}`,
  /** Machine-readable metadata of published articles (OAI-PMH / Crossref-style JSON) for indexing services. */
  indexingUrl: (slug) => `${API_URL}/indexing/articles?journal_slug=${encodeURIComponent(slug)}`,
};

export const apcApi = {
  forManuscript: (manuscriptId) => request(`/manuscripts/${manuscriptId}/apc-invoice`),
  /** Chief Editor / System Admin; data: { amount_cents?, currency? } (journal defaults otherwise). */
  issue: (manuscriptId, data = {}) => request(`/manuscripts/${manuscriptId}/apc-invoice`, { method: "POST", body: data }),
  get: (id) => request(`/apc-invoices/${id}`),
  pay: (id, note) => request(`/apc-invoices/${id}/pay`, { method: "POST", body: { note } }),
  receipt: (id) => request(`/apc-invoices/${id}/receipt`),
  requestWaiver: (id, reason) => request(`/apc-invoices/${id}/waiver-request`, { method: "POST", body: { reason } }),
  waive: (id, waiver_reason) => request(`/apc-invoices/${id}/waive`, { method: "POST", body: { waiver_reason } }),
  refund: (id, refund_reason) => request(`/apc-invoices/${id}/refund`, { method: "POST", body: { refund_reason } }),
};

export const referenceChecksApi = {
  run: (manuscriptId, versionNumber) => request(`/manuscripts/${manuscriptId}/versions/${versionNumber}/reference-checks`, { method: "POST" }),
  list: (manuscriptId, params) => request(`/manuscripts/${manuscriptId}/reference-checks`, { params }),
};

export const automationApi = {
  /** Chief Editor (own journal_id) or System Admin: reminders, invitation expiry and reassignment. */
  runSweep: (params) => request("/admin/automation/run-sweep", { method: "POST", params }),
};

export const manuscriptsApi = {
  create: (data) => request("/manuscripts", { method: "POST", body: data }),
  /** Own submissions plus those the user co-authors (read-only for co-authors). */
  mine: (params) => request("/manuscripts/me", { params }),
  get: (id) => request(`/manuscripts/${id}`),
  update: (id, data) => request(`/manuscripts/${id}`, { method: "PATCH", body: data }),
  versions: (id) => request(`/manuscripts/${id}/versions`),
  uploadVersion: (id, file, responseToReviewers) => {
    const form = new FormData();
    form.append("file", file);
    if (responseToReviewers) form.append("response_to_reviewers", responseToReviewers);
    return request(`/manuscripts/${id}/versions`, { method: "POST", form });
  },
  download: (id, v, name) => downloadFile(`/manuscripts/${id}/versions/${v}/download`, name),
  versionBlob: (id, v) => fetchBlob(`/manuscripts/${id}/versions/${v}/download`),
  /** Stateless: checks the PDF and returns suggested { title, abstract, keywords, warnings, ... }; 422 if unreadable. */
  extractMetadata: (file) => {
    const form = new FormData();
    form.append("file", file);
    return request("/manuscripts/extract-metadata", { method: "POST", form });
  },
  statusHistory: (id) => request(`/manuscripts/${id}/status-history`),
  submit: (id, note) => request(`/manuscripts/${id}/submit`, { method: "POST", body: { note } }),
  withdraw: (id, note) => request(`/manuscripts/${id}/withdraw`, { method: "POST", body: { note } }),
  assignEditor: (id, editor_id) => request(`/manuscripts/${id}/assign-editor`, { method: "POST", body: { editor_id } }),
  startDeskReview: (id, note) => request(`/manuscripts/${id}/desk-review`, { method: "POST", body: { note } }),
  deskReject: (id, rationale) => request(`/manuscripts/${id}/desk-reject`, { method: "POST", body: { rationale } }),
  /** override_reason: Chief Editor / System Admin only, when the technical check gate has not passed. */
  advanceToReview: (id, note, override_reason = null) => request(`/manuscripts/${id}/advance-to-review`, { method: "POST", body: { note, override_reason } }),
  resubmit: (id, note) => request(`/manuscripts/${id}/resubmit`, { method: "POST", body: { note } }),
  /** Ranked candidates with score breakdown and COI flags; include_conflicted=true also returns flagged ones. */
  recommendedReviewers: (id, params) => request(`/manuscripts/${id}/recommended-reviewers`, { params }),
  /** Automated technical check reports, newest first (author, editors, or an editor with a pending invitation). */
  technicalChecks: (id, params) => request(`/manuscripts/${id}/technical-checks`, { params }),
  /** Chief Editors / System Admins only. */
  recommendedEditors: (id, params) => request(`/manuscripts/${id}/recommended-editors`, { params }),
  /** accepted -> production; data: { note?, issue_id?, page_range? }. Runs a reference check too. */
  startProduction: (id, data) => request(`/manuscripts/${id}/production`, { method: "POST", body: data }),
  updateProduction: (id, data) => request(`/manuscripts/${id}/production`, { method: "PATCH", body: data }),
  /** production -> published (mints the DOI); data: { note?, issue_id?, page_range?, override_reason? }. */
  publish: (id, data) => request(`/manuscripts/${id}/publish`, { method: "POST", body: data }),
};

export const reviewsApi = {
  invite: (manuscriptId, data) => request(`/manuscripts/${manuscriptId}/invitations`, { method: "POST", body: data }),
  invitationsFor: (manuscriptId, params) => request(`/manuscripts/${manuscriptId}/invitations`, { params }),
  reviewsFor: (manuscriptId, params) => request(`/manuscripts/${manuscriptId}/reviews`, { params }),
  myInvitations: (params) => request("/review-invitations", { params }),
  getInvitation: (id) => request(`/review-invitations/${id}`),
  accept: (id) => request(`/review-invitations/${id}/accept`, { method: "POST" }),
  decline: (id, decline_reason) => request(`/review-invitations/${id}/decline`, { method: "POST", body: { decline_reason } }),
  submitReview: (id, data) => request(`/review-invitations/${id}/review`, { method: "POST", body: data }),
  /** Editors: cancel a pending invitation, or an accepted one whose review is not submitted yet. */
  cancel: (id) => request(`/review-invitations/${id}/cancel`, { method: "POST" }),
};

export const editorInvitationsApi = {
  /** The signed-in Handling Editor's invitations (paginated), each with a read-only manuscript preview. */
  mine: (params) => request("/editor-invitations/me", { params }),
  /** Chief Editors / System Admins: invitation history of one manuscript. */
  forManuscript: (manuscriptId) => request(`/manuscripts/${manuscriptId}/editor-invitations`),
  create: (manuscriptId, data) => request(`/manuscripts/${manuscriptId}/editor-invitations`, { method: "POST", body: data }),
  /** data: { action: "accept" | "decline", decline_reason? } */
  respond: (id, data) => request(`/editor-invitations/${id}/respond`, { method: "POST", body: data }),
  cancel: (id) => request(`/editor-invitations/${id}/cancel`, { method: "POST" }),
};

export const decisionsApi = {
  issue: (manuscriptId, data) => request(`/manuscripts/${manuscriptId}/decisions`, { method: "POST", body: data }),
  list: (manuscriptId) => request(`/manuscripts/${manuscriptId}/decisions`),
};

/** Fetch every page of a paginated collection (page_size max 100). */
export async function fetchAll(fn, params = {}) {
  const out = [];
  let page = 1;
  for (;;) {
    const res = await fn({ ...params, page, page_size: 100 });
    out.push(...res.items);
    if (out.length >= res.total || res.items.length === 0) break;
    page += 1;
  }
  return out;
}
