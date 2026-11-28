# JPMS Frontend (React + Vite)

Frontend for the **Journal Publishing Management System** backend
(`xeniya-kharissova/journal_publishing_system`, release tag `week-1-core`).

Every screen calls the real Week 1 API under `/api/v1` and follows its contract: JWT access/refresh, the `{code, message, details}` error envelope, the `page/page_size/total/items` pagination format, per-journal RBAC, and server-side anonymity masking.

## Quickstart

Everyone runs the app on their own computer. `127.0.0.1` always means "this computer", so a link only works on the machine that is running the servers.

### Requirements

- **Python 3.11 or newer** for the backend. Check with `python3 --version`: some Macs still have an older `python3` first on the PATH. Install from <https://www.python.org/downloads/> if needed.
- **Node.js LTS** for this frontend. Check with `node --version`. Install from <https://nodejs.org> if needed.

### 1. Backend (one terminal)

```bash
git clone https://github.com/xeniya-kharissova/journal_publishing_system.git
cd journal_publishing_system
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
cp .env.example .env               # Windows: copy .env.example .env
alembic upgrade head
python -m scripts.seed_demo
uvicorn app.main:app --reload      # leave this running
```

Open <http://127.0.0.1:8000/docs>. If the Swagger page loads, the backend is ready.

### 2. Frontend (a second terminal)

```bash
git clone https://github.com/abdemir21/jpms-frontend.git
cd jpms-frontend
cp .env.example .env               # VITE_API_URL=http://127.0.0.1:8000/api/v1
npm install
npm run dev                        # leave this running
```

Open <http://127.0.0.1:5173>. That port is already allowed in the backend CORS settings.

### Next time

Only the start commands are needed: `source .venv/bin/activate && uvicorn app.main:app --reload` in the backend folder, and `npm run dev` in the frontend folder. Stop a server with **Ctrl+C**.

### Demo accounts

Every seeded user has the password `DemoPassword123!`. The login page also has a **Demo accounts** list that fills in the form.

| Role | Email |
| --- | --- |
| System Admin | `admin@journal-platform.org` |
| Chief Editor | `chief.cs@journal-platform.org`, `chief.bio@journal-platform.org` |
| Handling Editor | `editor.cs@journal-platform.org`, `editor.bio@journal-platform.org` |
| Reviewer | `reviewer1@uni-alpha.edu`, `reviewer2@uni-beta.edu`, `reviewer3@uni-gamma.edu` |
| Author | `author1@uni-delta.edu`, `author2@uni-epsilon.edu` |

### Common problems

| Message | Fix |
| --- | --- |
| `command not found: alembic` / `uvicorn` | The virtual environment is not active. Run `source .venv/bin/activate` again. |
| `requires a different Python` during `pip install` | `python3` is older than 3.11. Create the venv with a newer one, for example `python3.12 -m venv .venv`. |
| SSL / certificate error during `pip install` (macOS) | Open **Applications → Python 3.x** and double-click **Install Certificates.command**. |
| Login fails with a network error | The backend is not running, or `.env` is missing in the frontend folder. |

## Pages

| URL | Page |
| --- | --- |
| `/` | Public home page (shown first to everyone) |
| `/login`, `/register` | Sign in and create an account |
| `/dashboard` | Role-aware dashboard: the author view, or the editor view for editors and admins |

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
