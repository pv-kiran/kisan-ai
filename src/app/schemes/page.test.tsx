import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SchemesPage from "@/app/schemes/page";
import { listPublishedSchemes } from "@/features/schemes/data/scheme-repository";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/features/schemes/data/scheme-repository", () => ({ listPublishedSchemes: vi.fn() }));

const listMock = vi.mocked(listPublishedSchemes);

beforeEach(() => listMock.mockReset());

async function renderPage() {
  render(await SchemesPage());
}

describe("schemes page", () => {
  it("lists schemes with the synthetic-data notice and disclaimer", async () => {
    listMock.mockResolvedValue({
      status: "success",
      schemes: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          code: "DEMO-ONE",
          name: "Sample One (fictional)",
          description: "Invented.",
          jurisdiction: "kerala",
        },
      ],
    });

    await renderPage();

    expect(screen.getByRole("heading", { name: "Sample One (fictional)" })).toBeInTheDocument();
    expect(screen.getByText("Kerala")).toBeInTheDocument();
    expect(screen.getByText(/every record on this page is fictional/i)).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent(/not an official government service/i);
  });

  it("says when nothing is published", async () => {
    listMock.mockResolvedValue({ status: "success", schemes: [] });

    await renderPage();

    expect(screen.getByText("No schemes are published yet.")).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("shows a safe message when loading fails", async () => {
    listMock.mockResolvedValue({ status: "error" });

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("could not be loaded");
    expect(screen.queryByText("No schemes are published yet.")).not.toBeInTheDocument();
  });
});
