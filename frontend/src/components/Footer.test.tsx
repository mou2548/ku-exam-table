import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Footer } from "./Footer";

describe("Footer", () => {
  it("says the dates are unofficial and should be checked again", () => {
    render(<Footer />);
    expect(screen.getByText(/Unofficial\. Dates come from the exam PDFs/)).toBeInTheDocument();
    expect(screen.getByText(/not affiliated with Kasetsart University/)).toBeInTheDocument();
  });

  it("opens the terms and disclaimer and closes them again", async () => {
    const user = userEvent.setup();
    render(<Footer withSource={false} />);
    await user.click(screen.getByRole("button", { name: "Terms and disclaimer" }));
    const dialog = screen.getByRole("dialog", { name: "Terms and disclaimer" });
    expect(dialog).toHaveTextContent("not responsible for a missed or wrong exam");
    expect(dialog).toHaveTextContent("Not official, check again");
    await user.click(screen.getByRole("button", { name: "Got it" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("links to the maker's profiles without third-party badges", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Instagram @_mourinyo" })).toHaveAttribute("href", "https://instagram.com/_mourinyo");
    expect(screen.getByRole("link", { name: "GitHub mou2548" })).toHaveAttribute("href", "https://github.com/mou2548");
    expect(document.querySelector("footer img")).toBeNull();
  });
});
