// Submission form: PDF metadata, journal recommendation and preview ([FE] 39), plus the backend team's 9 Dec notes.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ManuscriptForm from "../pages/ManuscriptForm";
import PdfPreview from "../components/PdfPreview";
import { buildCandidates } from "../components/candidates";
import { journalsApi, manuscriptsApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    manuscriptsApi: { ...real.manuscriptsApi, create: vi.fn(), uploadVersion: vi.fn(), extractMetadata: vi.fn() },
    journalsApi: { ...real.journalsApi, recommend: vi.fn() },
  };
});

const auth = {
  user: { id: 9, full_name: "Ana Author", email: "ana@uni.edu" },
  journals: [{ id: 1, title: "Journal of Systems" }, { id: 2, title: "Journal of Biology" }],
};
vi.mock("../auth/AuthContext", () => ({ useAuth: () => auth }));

const meta = { title: "PDF title", abstract: "PDF abstract", keywords: ["replay"], extraction_method: "heuristic", confidence: 0.8, warnings: [], extracted_word_count: 900 };
const pdf = () => new File(["%PDF-1.4"], "paper.pdf", { type: "application/pdf" });
const pick = (file) => fireEvent.change(screen.getByLabelText(/PDF file/), { target: { files: [file] } });
const renderForm = () =>
  render(
    <MemoryRouter initialEntries={["/manuscripts/new"]}>
      <Routes>
        <Route path="/manuscripts/new" element={<ManuscriptForm />} />
        <Route path="/manuscripts/:id" element={<p>Saved draft</p>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

describe("metadata from the PDF", () => {
  it("fills empty fields but keeps what the author typed until they choose the PDF values", async () => {
    manuscriptsApi.extractMetadata.mockResolvedValue(meta);
    renderForm();
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "My title" } });
    pick(pdf());
    expect(await screen.findByDisplayValue("PDF abstract")).toBeInTheDocument();
    expect(screen.getByText("replay")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("My title");
    expect(screen.getByRole("status")).toHaveTextContent("Filled from the PDF: abstract, keywords.");
    fireEvent.click(screen.getByRole("button", { name: "Replace with values from the PDF" }));
    expect(screen.getByLabelText("Title")).toHaveValue("PDF title");
  });

  it("shows why a PDF is rejected and does not upload it", async () => {
    manuscriptsApi.extractMetadata.mockRejectedValue(Object.assign(new Error("No searchable text"), { status: 422, code: "unextractable_pdf_text" }));
    manuscriptsApi.create.mockResolvedValue({ id: 7 });
    renderForm();
    pick(pdf());
    expect(await screen.findByText("No searchable text")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview PDF" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Journal"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "T" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Saved draft")).toBeInTheDocument();
    expect(manuscriptsApi.create).toHaveBeenCalledWith(expect.objectContaining({ abstract: "", journal_id: 1 }));
    expect(manuscriptsApi.uploadVersion).not.toHaveBeenCalled();
  });
});

describe("journal recommendation", () => {
  it("ranks journals with a similarity percentage and selects one", async () => {
    journalsApi.recommend.mockResolvedValue([
      { journal_id: 2, slug: "b", title: "Journal of Biology", similarity_percent: 81.6, matched_keywords: ["cells"], explanation: "Strong overlap" },
    ]);
    renderForm();
    const button = screen.getByRole("button", { name: "Recommend journal" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Cells" } });
    fireEvent.change(screen.getByLabelText(/Abstract/), { target: { value: "About cells" } });
    fireEvent.click(button);
    expect(await screen.findByText("82%")).toBeInTheDocument();
    expect(journalsApi.recommend).toHaveBeenCalledWith({ title: "Cells", abstract: "About cells", keywords: [] });
    fireEvent.click(screen.getByRole("button", { name: "Select Journal of Biology" }));
    expect(screen.getByLabelText("Journal")).toHaveValue("2");
    // Old percentages disappear when the text changes.
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Stars" } });
    expect(screen.queryByText("82%")).not.toBeInTheDocument();
  });
});

describe("PDF preview", () => {
  it("shows the PDF in a frame and releases it when closed", async () => {
    const { unmount } = render(<PdfPreview title="PDF v1" load={() => Promise.resolve(new Blob(["x"]))} onClose={() => {}} />);
    expect(await screen.findByTitle("PDF v1")).toHaveAttribute("src", "blob:preview");
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });

  it("shows the error when the file cannot be loaded", async () => {
    render(<PdfPreview title="PDF v1" load={() => Promise.reject(new Error("Forbidden"))} onClose={() => {}} />);
    expect(await screen.findByText("Forbidden")).toBeInTheDocument();
  });
});

describe("conflicts of interest in editor invitations", () => {
  const recommendations = [{ user_id: 4, full_name: "D", email: "d@j.org", coi_flags: ["shared_affiliation"], disqualification_reasons: ["coi:shared_affiliation"] }];
  it("blocks soft conflicts when inviting, but only warns when assigning", () => {
    const args = { recommendations, members: null, hardConflict: () => null };
    expect(buildCandidates({ ...args, blockAllCoi: true })[0]).toMatchObject({ group: "blocked", blocked: expect.stringContaining("shared affiliation") });
    expect(buildCandidates(args)[0]).toMatchObject({ group: "warning", blocked: null });
  });
});
