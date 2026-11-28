// One function per backend route (week-1-core, /api/v1).
import { request, downloadFile } from "./client";

export const authApi = {
  register: (data) => request("/auth/register", { method: "POST", body: data, auth: false }),
  login: (data) => request("/auth/login", { method: "POST", body: data, auth: false }),
};

export const usersApi = {
  me: () => request("/users/me"),
  updateMe: (data) => request("/users/me", { method: "PATCH", body: data }),
};

export const adminUsersApi = {
  list: (params) => request("/admin/users", { params }),
  get: (id) => request(`/admin/users/${id}`),
  setActive: (id, is_active) => request(`/admin/users/${id}`, { method: "PATCH", body: { is_active } }),
};

export const journalsApi = {
  list: (params) => request("/journals", { params, auth: false }),
  get: (id) => request(`/journals/${id}`, { auth: false }),
  create: (data) => request("/journals", { method: "POST", body: data }),
  update: (id, data) => request(`/journals/${id}`, { method: "PATCH", body: data }),
  getWorkflow: (id) => request(`/journals/${id}/workflow-config`),
  updateWorkflow: (id, data) => request(`/journals/${id}/workflow-config`, { method: "PATCH", body: data }),
  members: (id, params) => request(`/journals/${id}/members`, { params }),
  addMember: (id, data) => request(`/journals/${id}/members`, { method: "POST", body: data }),
  removeMember: (id, membershipId) => request(`/journals/${id}/members/${membershipId}`, { method: "DELETE" }),
  manuscripts: (id, params) => request(`/journals/${id}/manuscripts`, { params }),
};

export const manuscriptsApi = {
  create: (data) => request("/manuscripts", { method: "POST", body: data }),
  mine: (params) => request("/manuscripts", { params }),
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
  statusHistory: (id) => request(`/manuscripts/${id}/status-history`),
  submit: (id, note) => request(`/manuscripts/${id}/submit`, { method: "POST", body: { note } }),
  withdraw: (id, note) => request(`/manuscripts/${id}/withdraw`, { method: "POST", body: { note } }),
  assignEditor: (id, editor_id) => request(`/manuscripts/${id}/assign-editor`, { method: "POST", body: { editor_id } }),
  startDeskReview: (id, note) => request(`/manuscripts/${id}/desk-review`, { method: "POST", body: { note } }),
  deskReject: (id, rationale) => request(`/manuscripts/${id}/desk-reject`, { method: "POST", body: { rationale } }),
  advanceToReview: (id, note) => request(`/manuscripts/${id}/advance-to-review`, { method: "POST", body: { note } }),
  resubmit: (id, note) => request(`/manuscripts/${id}/resubmit`, { method: "POST", body: { note } }),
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
