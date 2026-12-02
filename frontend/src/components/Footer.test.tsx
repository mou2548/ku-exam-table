import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Footer } from "./Footer";

describe("Footer", () => {
  it("says the dates are not official and links to the official timetable", () => {
    render(<Footer />);
    expect(screen.getByText(/Not official\. Dates come from the exam PDFs/)).toBeInTheDocument();
    expect(screen.getByText(/not affiliated with Kasetsart University/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Official exam timetable" })).toHaveAttribute("href", "https://registrar.ku.ac.th/exam");
  });

  it("opens the terms and disclaimer and closes them again", async () => {
    const user = userEvent.setup();
    render(<Footer withSource={false} />);
    await user.click(screen.getByRole("button", { name: "Terms and disclaimer" }));
    const dialog = screen.getByRole("dialog", { name: "Terms and disclaimer" });
    expect(dialog).toHaveTextContent("not responsible for a missed or wrong exam");
    expect(dialog).toHaveTextContent("This site is not an official announcement");
    expect(within(dialog).getByRole("link", { name: "Official exam timetable" })).toHaveAttribute("href", "https://registrar.ku.ac.th/exam");
    expect(within(dialog).getByRole("link", { name: "@_mourinyo" })).toHaveAttribute("href", "https://instagram.com/_mourinyo");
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
