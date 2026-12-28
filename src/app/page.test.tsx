import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import HomePage from "@/app/page";

describe("home page", () => {
  it("names the product and describes it", () => {
    render(<HomePage />);

    expect(screen.getByRole("heading", { level: 1, name: "Kisan AI" })).toBeInTheDocument();
    expect(screen.getByText(/multilingual assistant/i)).toBeInTheDocument();
  });

  it("previews each feature with its availability", () => {
    render(<HomePage />);

    const cards = screen.getAllByRole("listitem");
    expect(cards.map((card) => within(card).getByRole("heading").textContent)).toEqual([
      "AI Assistant",
      "Scheme Explorer",
      "Eligibility Checker",
    ]);
    const statuses = ["Not available yet", "Preview with synthetic data", "Not available yet"];
    cards.forEach((card, index) => {
      expect(within(card).getByText(statuses[index] ?? "")).toBeInTheDocument();
    });
  });

  it("links only to the one preview that exists", () => {
    render(<HomePage />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/schemes",
    ]);
  });

  it("states that it is not an official government service", () => {
    render(<HomePage />);

    expect(screen.getByRole("contentinfo")).toHaveTextContent(
      /not an official government service\. It does not guarantee eligibility/i,
    );
  });
});
