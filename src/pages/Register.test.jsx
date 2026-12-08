import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Register from "./Register";

vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ login: vi.fn(), user: null }) }));

describe("Register password field (SCRUM-84)", () => {
  it("has a show/hide password toggle like the Login page", () => {
    render(<MemoryRouter><Register /></MemoryRouter>);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
  });
});
