# JPMS Frontend (React + Vite)

Frontend for the **Journal Publishing Management System** backend
(`xeniya-kharissova/journal_publishing_system`, release tag `week-1-core`).

Every screen calls the real Week 1 API under `/api/v1` and follows its contract: JWT access/refresh, the `{code, message, details}` error envelope, the `page/page_size/total/items` pagination format, per-journal RBAC, and server-side anonymity masking.

## Quickstart

1. Start the backend as described in its README:
   `alembic upgrade head && python -m scripts.seed_demo && uvicorn app.main:app --reload`
2. Then start this app:

```bash
cp .env.example .env        # VITE_API_URL=http://127.0.0.1:8000/api/v1
npm install
npm run dev                 # http://127.0.0.1:5173  (already whitelisted in backend CORS)
```

On the login page, open **Demo accounts** to fill in any seeded user. Every seeded user has the password `DemoPassword123!`.

## Structure

```
src/
  api/client.js        fetch wrapper: Bearer token, auto-refresh on 401, ApiError(code, details), PDF download
  api/endpoints.js     one function per backend route
  auth/AuthContext.jsx session + per-journal role detection
  components/          Layout (sidebar), ManuscriptActions (workflow modals), shared UI
  pages/               one file per screen
```

## Screens by role

| Role | Screens / actions |
| --- | --- |
| Everyone | Login and register, dashboard, journal directory and journal policy page, profile (ORCID, expertise, review capacity) |
| Author | Create and edit a draft with ordered co-authors, upload PDF v1, submit, withdraw. When a revision is requested: upload v2 or later with a response to reviewers, then resubmit. View decisions and masked reviews. |
| Reviewer | Invitation inbox (pending / in progress / completed / declined), accept or decline, download the PDF, structured review form (four 1–5 scores, a recommendation, comments to the author, confidential comments to the editor). Author identities are hidden by the server in double-anonymous journals. |
| Handling Editor | Queue of assigned manuscripts with days-in-stage vs. SLA. Start desk review, desk reject (rationale required), send to peer review, invite reviewers, see all reviews including confidential comments, issue a decision. |
| Chief Editor | Everything a Handling Editor can do, for the whole journal. Also: assign or reassign editors, override quality gates on accept (audited reason), edit workflow policy (anonymity mode, minimum reviewers, desk review, SLAs), manage journal members. |
| System Admin | User directory with activate/deactivate, create and edit journals (APC, DOI prefix, active flag), and Chief Editor powers in every journal. |

The manuscript page shows a status pipeline, a role-aware action bar, and tabs for Overview, Files, Reviews, Invitations, Decisions, and the immutable status audit trail.

## How per-journal roles are detected (Week 1 workaround)

`GET /users/me` does not return journal memberships. After login the app therefore probes, for each journal:

- `GET /journals/{id}/workflow-config`: a 200 response means the user is a **chief_editor**
- `GET /journals/{id}/manuscripts?page_size=1`: a 200 response means the user is a **handling_editor**

The expected 403 responses appear in the browser network tab and are harmless.

## Suggested backend additions (would simplify the frontend)

1. `GET /users/me/journal-roles`, which returns the current user's memberships. This would replace the probing above.
2. A way for **Handling Editors** to list a journal's reviewers. Today only Chief Editors and admins can call `GET /journals/{id}/members`, so handling editors must type the reviewer's user ID when inviting.
3. A user lookup that Chief Editors can call when adding members. Today only admins can search `/admin/users`, so chiefs must enter user IDs; users can see their own ID on the Profile page.
4. Admin listing of **inactive** journals. `GET /journals` returns active journals only.
5. `accepted → production → published` transitions are not exposed yet. They are planned for the publishing week.
