import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { apcApi, authApi, manuscriptsApi, publicApi, referenceChecksApi, volumesApi } from "../api/endpoints";
import { passwordRules, isStrongPassword } from "../auth/passwordPolicy";
import { DoiDisplay, ErrorAlert } from "../components/ui";
import TechnicalChecksPanel from "../components/TechnicalChecksPanel";
import ReferenceChecksPanel from "../components/ReferenceChecksPanel";
import ManuscriptActions from "../components/ManuscriptActions";
import ApcPanel from "../components/ApcPanel";
import { ArticlePage } from "../pages/PublicReader";
import { ForgotPassword, ResetPassword } from "../pages/AccountPages";

// Sprint 4/5 backend integration: publishing, open-access reader, APC, reference checks,
// research-integrity advisories, password policy, password reset and 429 handling.

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    authApi: { ...real.authApi, requestPasswordReset: vi.fn(), confirmPasswordReset: vi.fn() },
    manuscriptsApi: { ...real.manuscriptsApi, technicalChecks: vi.fn(), publish: vi.fn(), startProduction: vi.fn() },
    volumesApi: { ...real.volumesApi, list: vi.fn(), issues: vi.fn(), updateIssue: vi.fn() },
    publicApi: { ...real.publicApi, article: vi.fn(), citation: vi.fn() },
    referenceChecksApi: { ...real.referenceChecksApi, list: vi.fn(), run: vi.fn() },
    apcApi: { ...real.apcApi, forManuscript: vi.fn(), pay: vi.fn() },
  };
});

vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: null }) }));

const err = (status, code, details = null) => Object.assign(new Error(code), { status, code, details });

beforeEach(() => {
  publicApi.article.mockResolvedValue({ id: 5 });
  volumesApi.list.mockResolvedValue([{ id: 1, journal_id: 1, number: 1, year: 2026, title: null }]);
  volumesApi.issues.mockResolvedValue([{ id: 7, volume_id: 1, number: 2, title: "Autumn", status: "draft" }]);
});

describe("password policy (same rules as the backend)", () => {
  it("accepts a strong password and rejects weak ones", () => {
    expect(isStrongPassword("Journal2026", "a@b.c")).toBe(true);
    expect(isStrongPassword("password123")).toBe(false); // common, no uppercase
    expect(isStrongPassword("Password123")).toBe(false); // the backend compares case-insensitively
    expect(isStrongPassword("aaaaaaaa")).toBe(false);
    expect(isStrongPassword("Short1")).toBe(false);
  });
  it("does not allow the email address as password", () => {
    const failed = passwordRules("Me@Uni.edu1", "me@uni.edu1").filter(([, , ok]) => !ok).map(([k]) => k);
    expect(failed).toEqual(["email"]);
  });
});

describe("rate limiting (429)", () => {
  it("tells the user how long to wait", () => {
    render(<ErrorAlert error={err(429, "rate_limit_exceeded", { retry_after_seconds: 42 })} />);
    expect(screen.getByText("Too many attempts.")).toBeInTheDocument();
    expect(screen.getByText("Please wait 42 seconds before trying again.")).toBeInTheDocument();
  });
});

describe("research-integrity advisory checks", () => {
  it("shows warnings as advisory and highlights a possible resubmission", async () => {
    manuscriptsApi.technicalChecks.mockResolvedValue([
      {
        id: 1,
        version_number: 1,
        status: "passed",
        created_at: "2026-12-19T10:00:00",
        checks: [
          { rule: "minimum_word_count", passed: true, severity: "error", message: "4,000 words." },
          { rule: "statistical_sanity", passed: false, severity: "warning", message: "p = 1.4 is impossible." },
          { rule: "prior_rejected_resubmission", passed: false, severity: "warning", message: "Matches rejected #4 (91%).", details: { prior_rejected_manuscript_id: 4 } },
        ],
      },
    ]);
    render(
      <MemoryRouter>
        <TechnicalChecksPanel manuscript={{ id: 3, current_version_number: 1 }} journal={{ workflow_config: { require_technical_check_pass: true } }} />
      </MemoryRouter>
    );
    expect(await screen.findByText("Research-integrity checks (advisory)")).toBeInTheDocument();
    expect(screen.getAllByLabelText("advisory warning")).toHaveLength(2);
    expect(screen.queryByLabelText("failed")).not.toBeInTheDocument();
    expect(screen.getByText("Possible resubmission of a rejected manuscript.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open manuscript #4" })).toHaveAttribute("href", "/manuscripts/4");
  });
});

describe("production and publication ([FE] 46)", () => {
  const journal = { doi_prefix: "10.9999", apc_enabled: true, workflow_config: { require_desk_review: false, min_reviewers: 1 } };
  const m = (status) => ({ id: 5, journal_id: 1, status, submitter_id: 9, co_authors: [], current_version_number: 2, current_review_round: 1, assigned_editor_id: 2, issue_id: null, page_range: null });
  const renderActions = (status, isChief = true) =>
    render(
      <MemoryRouter>
        <ManuscriptActions manuscript={m(status)} journal={journal} viewer={{ isEditor: true, isChief, isOwner: false }} reviews={[]} onChange={() => {}} />
      </MemoryRouter>
    );

  it("starts production for an accepted manuscript with an issue", async () => {
    manuscriptsApi.startProduction.mockResolvedValue({});
    renderActions("accepted");
    fireEvent.click(screen.getByRole("button", { name: "Start production" }));
    const select = await screen.findByRole("combobox");
    await waitFor(() => expect(screen.getByRole("option", { name: /Vol\. 1 \(2026\), No\. 2/ })).toBeInTheDocument());
    fireEvent.change(select, { target: { value: "7" } });
    fireEvent.change(screen.getByLabelText(/Pages/), { target: { value: "1-12" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Start production" })[1]);
    await waitFor(() => expect(manuscriptsApi.startProduction).toHaveBeenCalledWith(5, { issue_id: 7, page_range: "1-12", note: null }));
  });

  it("asks a Chief Editor for an override reason when the APC is unpaid, then shows the DOI", async () => {
    manuscriptsApi.publish
      .mockRejectedValueOnce(err(409, "apc_payment_required"))
      .mockResolvedValueOnce({ id: 5, doi: "10.9999/jcs.2026.5", page_range: "1-12" });
    renderActions("production");
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    const select = await screen.findByRole("combobox");
    await waitFor(() => expect(screen.getByRole("option", { name: /No\. 2/ })).toBeInTheDocument());
    fireEvent.change(select, { target: { value: "7" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Publish" })[1]);
    expect(await screen.findByText(/The article processing charge \(APC\) is not paid yet/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Override reason/), { target: { value: "Waiver agreed by email" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish with override" }));
    expect(await screen.findByText("Article published")).toBeInTheDocument();
    expect(manuscriptsApi.publish).toHaveBeenLastCalledWith(5, { issue_id: 7, page_range: null, note: null, override_reason: "Waiver agreed by email" });
    expect(screen.getByRole("link", { name: "10.9999/jcs.2026.5" })).toHaveAttribute("href", "https://doi.org/10.9999/jcs.2026.5");
  });
});

describe("publishing into a draft issue", () => {
  it("explains the article is not public yet and lets the Chief Editor publish the issue", async () => {
    manuscriptsApi.publish.mockResolvedValueOnce({ id: 5, doi: "10.9999/jcs.2026.5", issue_id: 7 });
    publicApi.article.mockRejectedValueOnce(err(404, "article_not_found"));
    volumesApi.updateIssue.mockResolvedValue({});
    render(
      <MemoryRouter>
        <ManuscriptActions
          manuscript={{ id: 5, journal_id: 1, status: "production", submitter_id: 9, co_authors: [], current_version_number: 1, current_review_round: 1, issue_id: 7 }}
          journal={{ doi_prefix: "10.9999", apc_enabled: false, workflow_config: { require_desk_review: false, min_reviewers: 1 } }}
          viewer={{ isEditor: true, isChief: true, isOwner: false }}
          reviews={[]}
          onChange={() => {}}
        />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await screen.findByRole("option", { name: /draft issue/ });
    fireEvent.click(screen.getAllByRole("button", { name: "Publish" })[1]);
    expect(await screen.findByText(/readers cannot see it yet/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View public article" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Publish the issue now" }));
    await waitFor(() => expect(volumesApi.updateIssue).toHaveBeenCalledWith(1, 7, { status: "published" }));
    expect(await screen.findByRole("link", { name: "View public article" })).toBeInTheDocument();
  });
});

describe("open-access article page ([FE] 49–51)", () => {
  it("shows authors with ORCID, the DOI link and citation export", async () => {
    publicApi.article.mockResolvedValue({
      id: 6, journal_id: 2, journal_title: "Open Bio", title: "Atlas", abstract: "Abs", keywords: ["qc"], doi: "10.9998/ob.2026.6",
      published_at: "2026-12-17T15:39:56", page_range: "1-14", issue_id: 3, issue_number: 1, volume_number: 1, volume_year: 2026,
      authors: [{ author_order: 1, full_name: "Dr. Kenji", affiliation: "Lab", orcid: "0000-0002-1825-0097", is_corresponding: true }],
      view_count: 5, download_count: 3, journal_issn: "2891-1120",
    });
    publicApi.citation.mockResolvedValue("@article{kenji2026_6}");
    render(
      <MemoryRouter initialEntries={["/articles/6"]}>
        <Routes><Route path="/articles/:articleId" element={<ArticlePage />} /></Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole("heading", { name: "Atlas" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ORCID of Dr. Kenji" })).toHaveAttribute("href", "https://orcid.org/0000-0002-1825-0097");
    expect(screen.getByRole("link", { name: "https://doi.org/10.9998/ob.2026.6" })).toBeInTheDocument();
    expect(await screen.findByText("@article{kenji2026_6}")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "RIS" }));
    await waitFor(() => expect(publicApi.citation).toHaveBeenLastCalledWith(6, "ris"));
    expect(screen.getByRole("link", { name: "Download RIS" }).getAttribute("href")).toMatch(/\/public\/articles\/6\/citation\?format=ris$/);
    expect(screen.getByRole("link", { name: "Download PDF" }).getAttribute("href")).toMatch(/\/public\/articles\/6\/pdf$/);
  });
});

describe("reference validation tab", () => {
  it("lists unmatched citations, uncited references and DOI checks", async () => {
    referenceChecksApi.list.mockResolvedValue([
      {
        id: 1, version_number: 2, status: "issues_found", in_text_citations_count: 5, references_count: 4, created_at: "2026-12-19T10:00:00",
        report: {
          detected_style: "numeric", has_references_section: true, unmatched_in_text_citations: ["[7]"],
          uncited_references: [{ index: 3, label: "[4]", raw_text: "Old paper." }],
          format_mismatches: [{ code: "mixed", message: "Mixed citation styles." }],
          doi_verifications: [{ reference_index: 0, reference_label: "[1]", doi: "10.1000/x", doi_valid: true, verified_online: false, metadata_mismatches: [] }],
        },
      },
    ]);
    render(<ReferenceChecksPanel manuscript={{ id: 3, current_version_number: 2 }} />);
    expect(await screen.findByText("[7]")).toBeInTheDocument();
    expect(screen.getByText("Old paper.")).toBeInTheDocument();
    expect(screen.getByText("Mixed citation styles.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "10.1000/x" })).toBeInTheDocument();
    expect(screen.getByText("Issues found")).toBeInTheDocument();
  });
});

describe("APC invoice on the manuscript page ([FE] 53)", () => {
  it("lets the author pay a pending invoice (simulated)", async () => {
    const pending = { id: 9, invoice_number: "APC-1", amount_cents: 150000, currency: "EUR", status: "pending", waiver_requested: false };
    apcApi.forManuscript.mockResolvedValue(pending);
    apcApi.pay.mockResolvedValue({ ...pending, status: "paid", paid_at: "2026-12-19T10:00:00", receipt_number: "RCPT-1" });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<ApcPanel manuscript={{ id: 5, status: "accepted" }} journal={{ apc_enabled: true }} isPayer isChief={false} />);
    fireEvent.click(await screen.findByRole("button", { name: "Pay now (simulated)" }));
    expect(await screen.findByText("Payment received. A receipt is available.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Receipt" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument();
  });
});

describe("forgot / reset password", () => {
  it("requests a reset code by email", async () => {
    authApi.requestPasswordReset.mockResolvedValue({ message: "ok" });
    render(<MemoryRouter><ForgotPassword /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "author1@uni-delta.edu" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset code" }));
    expect(await screen.findByText(/a reset code has been sent/)).toBeInTheDocument();
    expect(authApi.requestPasswordReset).toHaveBeenCalledWith("author1@uni-delta.edu");
  });

  it("only allows a strong, repeated new password and sends the code from the link", async () => {
    authApi.confirmPasswordReset.mockResolvedValue({ message: "ok" });
    render(
      <MemoryRouter initialEntries={["/reset-password?token=abc123"]}>
        <Routes>
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByLabelText("Reset code")).toHaveValue("abc123");
    const submit = screen.getByRole("button", { name: "Set new password" });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "password123" } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "NewJournal2026" } });
    fireEvent.change(screen.getByLabelText("Repeat new password"), { target: { value: "NewJournal2026" } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(authApi.confirmPasswordReset).toHaveBeenCalledWith("abc123", "NewJournal2026");
  });
});

describe("DOI display ([FE] 49)", () => {
  it("shows 'DOI pending' before publication and a doi.org link after", () => {
    const { rerender } = render(<DoiDisplay doi={null} status="production" />);
    expect(screen.getByText("DOI pending")).toBeInTheDocument();
    rerender(<DoiDisplay doi={null} status="under_review" />);
    expect(screen.queryByText("DOI pending")).not.toBeInTheDocument();
    rerender(<DoiDisplay doi="10.9999/jcs.2026.5" status="published" />);
    expect(screen.getByRole("link", { name: "https://doi.org/10.9999/jcs.2026.5" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
  });
});
