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

## Tests

```bash
npm test             # run all tests once
npm run test:watch   # re-run tests while you edit
```

Tests use [Vitest](https://vitest.dev) and Testing Library in a simulated browser. API calls are mocked inside the
tests, so **no backend is needed**. They cover the backend-reported fixes (withdraw rules, member pickers, dates,
failed list pages), journal roles, conflict of interest, notifications links and the plagiarism tab.
Test files sit next to the code they test (`*.test.jsx`).

GitHub Actions (`.github/workflows/ci.yml`) runs `npm ci`, `npm test` and `npm run build` on every push and pull request.

## Pages

| URL | Page |
| --- | --- |
| `/` | Public home page (shown first to everyone) |
| `/login`, `/register` | Sign in and create an account (live password checklist: 8+ characters, upper and lower case, a number, not a common password) |
| `/forgot-password`, `/reset-password` | Ask for a reset code by email, then choose a new password with it. The code is only delivered when the backend has SMTP configured (without SMTP, the backend does not record these emails in the Email Log) |
| `/verify-email` | Enter the email verification code; a banner with "Send a new code" is shown until the email is verified |
| `/articles`, `/articles/:id` | Open-access reader (no login): search published articles; article page with authors and ORCID, DOI, HTML full text, PDF, BibTeX / RIS / CSL-JSON export, views and downloads |
| `/journals/:id/archive`, `/journals/:id/issues/:issueId` | Journal archive (volumes and published issues) and an issue's table of contents |
| `/dashboard` | Role-aware dashboard: the author view, or the editor view for editors and admins |
| `/journals`, `/journals/:id` | Journal directory and journal pages (public, no login needed) |
| `/notifications` | All notifications, with an unread filter and "mark all as read" |
| `/manuscripts/new` | New submission: PDF first (title, abstract and keywords are filled in from it), PDF preview, "Recommend journal" with a similarity percentage |
| `/manuscripts/:id` | Manuscript page (PDF preview and download in Files); editors also get the **Plagiarism**, **Technical check**, **References** and (Chief Editor) **Editor invitations** tabs; production and publishing actions; APC card; co-authors get a read-only view |
| `/editor-invitations` | Handling Editor: invitations to handle new submissions (preview, accept, decline); badge in the sidebar |
| `/editorial/:id` | Editorial queue with the **Workflow delays** panel (Chief Editor: "Run sweep now") |
| `/journal-admin/:id` | Chief Editor: workflow policy with automation options and invitation deadlines, editorial team (add members by searching users), email templates |
| `/journal-admin/:id/issues` | Volumes & issues: Chief Editor creates and edits volumes and issues and publishes an issue; Handling Editors can view them |
| `/journal-admin/:id/analytics` | Chief Editor: submissions by status, acceptance and rejection rates, time to decision and publication, most read articles |
| `/journal-admin/:id/reviewers` | Chief and Handling Editors: reviewer statistics (load, quota, completion rate, response and review times) |
| `/journal-admin/:id/apc` | Chief Editor (APC journals): invoices with pay, waive, refund and receipt |
| `/admin/journals` | System Admin: all journals with an Active / Inactive filter; deactivate or reactivate |
| `/admin/email-logs` | System Admin: log of every notification email |
| `/admin/users` | System Admin: activate or deactivate accounts; edit availability and workload quotas |
| `/profile` | Profile: ORCID check, expertise, availability, review and editing quotas |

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
| Everyone | Login and register, dashboard, journal directory and journal policy page, profile (ORCID check, expertise, availability, review quotas) |
| Author | Create and edit a draft with ordered co-authors, upload PDF v1 (metadata filled in from the PDF, preview, journal recommendation), submit, withdraw. When a revision is requested: upload v2 or later with a response to reviewers, then resubmit. View decisions and masked reviews. |
| Reviewer | Invitation inbox (pending / in progress / completed / declined), accept or decline, download the PDF, structured review form (four 1–5 scores, a recommendation, comments to the author, confidential comments to the editor). Author identities are hidden by the server in double-anonymous journals. |
| Handling Editor | Queue of assigned manuscripts with days-in-stage vs. SLA. Start desk review, desk reject (rationale required), send to peer review, invite reviewers, see all reviews including confidential comments, issue a decision. |
| Chief Editor | Everything a Handling Editor can do, for the whole journal. Also: assign or reassign editors, override quality gates on accept and the technical check gate on "Send to peer review" (audited reason), edit workflow policy (anonymity mode, minimum reviewers, desk review, SLAs, automation options), manage journal members. |
| System Admin | User directory with activate/deactivate, availability and quotas, create and edit journals (APC, DOI prefix, active flag), and Chief Editor powers in every journal. |

The manuscript page shows a status pipeline, a role-aware action bar, and tabs for Overview, Files, Reviews, Invitations, Decisions, and the immutable status audit trail.

## How per-journal roles are detected

After login the app calls `GET /users/me/journal-roles` (one row per journal role) and keeps the highest
editorial role per journal (Chief Editor over Handling Editor). System Admins are treated as Chief Editor
of every journal through `is_system_admin` on `GET /users/me`.

Conflict of interest: on a manuscript where the user is the submitter or a linked co-author, editorial
actions are hidden (System Admins excepted). The backend enforces the same rule.

## Week 2 backend features used by the frontend

| Feature | Endpoints |
| --- | --- |
| Journal roles | `GET /users/me/journal-roles` |
| Reviewer list for Handling Editors | `GET /journals/{id}/members?role=reviewer` |
| User search (Chief Editors, admins) | `GET /users/search?q=` (at least 2 characters) |
| Admin journal directory | `GET /admin/journals?is_active=` |
| Cancel a review invitation | `POST /review-invitations/{id}/cancel` |
| Notifications | `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all` |
| Email templates and log | `GET/PUT /journals/{id}/email-templates`, `GET /admin/email-logs` |
| Plagiarism screening | `POST /manuscripts/{id}/versions/{v}/plagiarism-checks`, `GET /manuscripts/{id}/plagiarism-reports` |

## Sprint 3 backend features used by the frontend

| Feature | Endpoints | Where |
| --- | --- | --- |
| Recommended reviewers / editors with COI flags | `GET /manuscripts/{id}/recommended-reviewers?include_conflicted=true`, `.../recommended-editors?include_conflicted=true` | Invite reviewer, Assign editor, Invite editor dialogs: ranked by match; shared affiliation / prior co-authorship shown as a warning that needs a confirmation; authors, yourself and the assigned editor are blocked |
| Editor invitations | `GET /editor-invitations/me`, `POST /editor-invitations/{id}/respond`, `GET/POST /manuscripts/{id}/editor-invitations`, `POST /editor-invitations/{id}/cancel` | `/editor-invitations`, banner on the manuscript page for an invited editor (read-only preview, PDF after accepting), Chief Editor tab + "Invite editor" |
| Automated technical check | `GET /manuscripts/{id}/technical-checks` | Technical check tab (six rules, gate message if the journal requires a pass) |
| SLA delays and sweep | `GET /journals/{id}/workflow-delays?severity=`, `POST /admin/automation/run-sweep?journal_id=` | Workflow delays panel in the editorial queue |
| PDF metadata and journal recommendation | `POST /manuscripts/extract-metadata`, `POST /journals/recommend` | New submission form: fills empty fields from the PDF, ranks journals by similarity percent |
| PDF preview | `GET /manuscripts/{id}/versions/{v}/download` (Bearer token, shown from a blob URL) | Files tab, review invitation page, new submission form |
| Clear PDF and ORCID errors | `invalid_pdf_signature`, `invalid_pdf_structure`, `unextractable_pdf_text`, `file_too_large`, `empty_file`, `invalid_orcid` | Shown as plain sentences with what to do next |
| Automation options | `PATCH /journals/{id}/workflow-config` (`auto_assign_editor`, `auto_invite_reviewers`, `auto_run_plagiarism_on_submit`, `require_technical_check_pass`, `editor_invitation_sla_days`, `reviewer_invitation_response_days`) | Journal settings |
| Technical check override | `POST /manuscripts/{id}/advance-to-review` with `override_reason` | "Send to peer review": after `technical_check_failed`, a Chief Editor can continue with a reason |
| Availability, quotas, ORCID | `PATCH /users/me`, `PATCH /admin/users/{id}`, `GET /orcid/{orcid}` | Profile, admin user directory |
| Names instead of IDs | `assigned_editor_name`, `changed_by_name`, `unassigned_only=true`, `manuscript_status` on review invitations | Queue, Details, History, review invitations |


## Sprint 4/5 backend features used by the frontend

| Feature | Endpoints | Where |
| --- | --- | --- |
| Production and publication | `POST/PATCH /manuscripts/{id}/production`, `POST /manuscripts/{id}/publish`, `POST /manuscripts/{id}/versions` (final PDF) | Manuscript page: "Start production" (accepted), "Issue & pages", "Upload final PDF", "Publish" (issue required; the DOI is shown afterwards). When the APC is unpaid, a Chief Editor can publish with an override reason |
| Volumes and issues | `GET/POST/PATCH /journals/{id}/volumes`, `.../volumes/{vid}/issues`, `PATCH /journals/{id}/issues/{iid}` | Volumes & issues page; issue picker in the production dialogs |
| Open-access reader | `GET /public/articles`, `/public/articles/{id}`, `/html`, `/pdf`, `/citation?format=`, `/public/journals/{slug}/volumes`, `/issues/{iid}` | `/articles`, article page, journal archive and issue pages; latest articles on the journal page |
| Analytics and reviewer statistics | `GET /journals/{id}/analytics`, `GET /journals/{id}/reviewer-stats`, `GET /users/me/reviewer-stats` | Analytics and Reviewer statistics pages; "My reviewer statistics" on the Reviews page |
| APC invoices | `GET/POST /manuscripts/{id}/apc-invoice`, `GET /journals/{id}/apc-invoices`, `POST /apc-invoices/{id}/pay`, `/waiver-request`, `/waive`, `/refund`, `GET /apc-invoices/{id}/receipt` | APC card on the manuscript page (author pays or asks for a waiver; Chief Editor issues, waives, refunds) and the APC invoices page |
| Reference validation | `POST /manuscripts/{id}/versions/{v}/reference-checks`, `GET /manuscripts/{id}/reference-checks` | References tab: unmatched citations, uncited references, style problems, DOI checks |
| Research-integrity advisories | `severity` on technical check rules (`methodology_and_reproducibility`, `statistical_sanity`, `text_integrity_anomalies`, `prior_rejected_resubmission`) | Technical check tab: advisory rules shown with ⚠ / ℹ (never as failed); a warning with a link when the PDF matches a rejected manuscript |
| Co-authored manuscripts | `GET /manuscripts/me` | My Submissions lists co-authored manuscripts with a "Co-author" tag; the manuscript page is read-only for them |
| Account security | `POST /auth/logout`, `/auth/password-reset/request`, `/auth/password-reset/confirm`, `/auth/email-verification/confirm`, `/auth/email-verification/resend` | Logout revokes the refresh token on the server; forgot/reset password and email verification pages |
| Rate limiting and new error codes | `429 rate_limit_exceeded` (`details.retry_after_seconds`), `token_revoked`, `apc_payment_required`, `issue_required_for_publication`, reset/verification token errors | Shown as plain sentences, with "Please wait N seconds" for 429 |
