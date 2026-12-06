import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ErrorAlert, StatusBadge, formatDate, parseDate } from "./ui";

describe("parseDate / formatDate ([FE] 12: timestamps)", () => {
  const expected = Date.UTC(2026, 0, 20, 10, 30, 0);

  it.each([
    ["naive (SQLite, meaning UTC)", "2026-01-20T10:30:00"],
    ["Z suffix", "2026-01-20T10:30:00Z"],
    ["+00:00 offset (PostgreSQL)", "2026-01-20T10:30:00+00:00"],
    ["microseconds with offset", "2026-01-20T10:30:00.123456+00:00"],
    ["other time zone", "2026-01-20T13:30:00+03:00"],
  ])("reads %s", (_label, value) => {
    const d = parseDate(value);
    expect(Number.isNaN(d.getTime())).toBe(false);
    expect(Math.abs(d.getTime() - expected)).toBeLessThan(1000);
  });

  it("returns null for empty values and formatDate shows a dash", () => {
    expect(parseDate(null)).toBeNull();
    expect(formatDate(null)).toBe("—");
    expect(formatDate("")).toBe("—");
  });

  it("never prints 'Invalid Date' for offset timestamps", () => {
    expect(formatDate("2026-01-20T10:30:00+00:00")).not.toMatch(/Invalid/);
  });
});

describe("ErrorAlert quality-gate messages ([FE] 18: plagiarism gate)", () => {
  const error = {
    message: "Quality gate failed",
    code: "quality_gate_failed",
    details: {
      violations: [
        { gate: "min_reviewers", required: 2, actual: 1, review_round: 1 },
        { gate: "plagiarism_check", reason: "plagiarism_report_missing", version_number: 1 },
        { gate: "plagiarism_check", reason: "high_similarity_detected", version_number: 2, similarity_score: 41.25 },
      ],
    },
  };

  it("explains every violation in plain words", () => {
    render(<ErrorAlert error={error} />);
    expect(screen.getByRole("alert")).toHaveTextContent("required 2, actual 1 (round 1)");
    expect(screen.getByRole("alert")).toHaveTextContent("run a plagiarism check on version 1");
    expect(screen.getByRole("alert")).toHaveTextContent("high similarity (41.3%)");
    expect(screen.getByRole("alert")).not.toHaveTextContent("undefined");
  });

  it("renders nothing without an error", () => {
    const { container } = render(<ErrorAlert error={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("StatusBadge labels for Week 2 statuses", () => {
  it.each([
    ["cancelled", "Cancelled"],
    ["clean", "Clean"],
    ["flagged", "Flagged"],
    ["high_similarity", "High similarity"],
  ])("%s -> %s", (status, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toHaveClass(`badge-${status}`);
  });
});
