// Conflict-of-interest rules that mirror the backend (manuscript_service.is_manuscript_author_or_coauthor
// and review_service invite checks). The backend still enforces them (409); these only keep the UI honest.

const norm = (email) => (email || "").trim().toLowerCase();

/** True if the user is the submitter or a co-author, matched by user ID or by email. */
export function isManuscriptAuthor(manuscript, user) {
  if (!user) return false;
  if (manuscript.submitter_id != null && manuscript.submitter_id === user.id) return true;
  const email = norm(user.email);
  return (manuscript.co_authors || []).some((a) => (a.user_id != null && a.user_id === user.id) || (email && norm(a.email) === email));
}

/**
 * Why a user cannot be invited as reviewer for this manuscript, or null if they can.
 * Hard rules only: author/co-author, inviting yourself, the assigned Handling Editor.
 */
export function reviewerConflict(manuscript, user, currentUserId) {
  if (isManuscriptAuthor(manuscript, user)) return "author (conflict of interest)";
  if (currentUserId != null && user.id === currentUserId) return "you cannot invite yourself";
  if (manuscript.assigned_editor_id != null && user.id === manuscript.assigned_editor_id) return "assigned editor of this manuscript";
  return null;
}
