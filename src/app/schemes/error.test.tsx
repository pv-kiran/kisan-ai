import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import SchemesError from "@/app/schemes/error";

describe("schemes error boundary", () => {
  it("shows a safe message and retries on request", () => {
    const retry = vi.fn();
    render(<SchemesError retry={retry} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledTimes(1);
  });
});
