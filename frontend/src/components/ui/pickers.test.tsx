import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import i18n from "@/i18n";
import { DateField } from "./date-field";
import { TimeField } from "./time-field";

function Dates({ initial = "", lang = "en" as "en" | "th" }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="d">Date</label>
      <DateField id="d" name="date" value={value} onChange={setValue} lang={lang} today="2027-03-16" monthHint="2027-03-15" />
      <output data-testid="value">{value}</output>
      <button type="button">elsewhere</button>
    </>
  );
}

function Times({ initial = "" }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="t">Time</label>
      <TimeField id="t" name="start" value={value} onChange={setValue} />
      <output data-testid="value">{value}</output>
      <button type="button">elsewhere</button>
    </>
  );
}

describe("DateField", () => {
  it("shows a placeholder, then the chosen date in words", async () => {
    const user = userEvent.setup();
    render(<Dates />);
    expect(screen.getByRole("button", { name: /Date/ })).toHaveTextContent("Choose a date");
    await user.click(screen.getByRole("button", { name: /Date/ }));
    await user.click(screen.getByRole("button", { name: "Saturday, 20 March 2027" }));
    expect(screen.getByTestId("value")).toHaveTextContent("2027-03-20");
    expect(screen.getByRole("button", { name: /Date/ })).toHaveTextContent(/Sat.*20 Mar 2027/);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens on the month of the chosen date, with Sunday first", async () => {
    const user = userEvent.setup();
    render(<Dates initial="2027-04-09" />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    expect(screen.getByText("April 2027")).toBeInTheDocument();
    const days = screen.getAllByRole("button", { name: /20(26|27)$/ });
    expect(days[0]).toHaveAccessibleName("Sunday, 28 March 2027");
    expect(screen.getByRole("button", { name: "Friday, 9 April 2027" })).toHaveAttribute("aria-pressed", "true");
  });

  it("goes to the next and previous month", async () => {
    const user = userEvent.setup();
    render(<Dates />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByText("April 2027")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await user.click(screen.getByRole("button", { name: "Previous month" }));
    expect(screen.getByText("February 2027")).toBeInTheDocument();
  });

  it("moves with the arrow keys and chooses with Enter", async () => {
    const user = userEvent.setup();
    render(<Dates />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    expect(screen.getByRole("button", { name: "Monday, 15 March 2027" })).toHaveFocus();
    await user.keyboard("{ArrowRight}{ArrowDown}");
    expect(screen.getByRole("button", { name: "Tuesday, 23 March 2027" })).toHaveFocus();
    await user.keyboard("{PageDown}");
    expect(screen.getByRole("button", { name: "Friday, 23 April 2027" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("value")).toHaveTextContent("2027-04-23");
  });

  it("closes with Escape and gives focus back to the field", async () => {
    const user = userEvent.setup();
    render(<Dates />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Date/ })).toHaveFocus();
    expect(screen.getByTestId("value")).toHaveTextContent("");
  });

  it("closes when the student clicks elsewhere", async () => {
    const user = userEvent.setup();
    render(<Dates />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    await user.click(screen.getByRole("button", { name: "elsewhere" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("has a shortcut to today", async () => {
    const user = userEvent.setup();
    render(<Dates />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(screen.getByTestId("value")).toHaveTextContent("2027-03-16");
  });

  it("marks today", async () => {
    const user = userEvent.setup();
    render(<Dates />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    expect(screen.getByRole("button", { name: "Tuesday, 16 March 2027" })).toHaveAttribute("aria-current", "date");
  });

  it("reads in Thai", async () => {
    await i18n.changeLanguage("th");
    const user = userEvent.setup();
    render(<Dates lang="th" />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/มีนาคม/)).toBeInTheDocument();
  });
});

describe("TimeField", () => {
  it("accepts a typed time and tidies it when the student leaves the field", async () => {
    const user = userEvent.setup();
    render(<Times />);
    await user.type(screen.getByLabelText("Time"), "930");
    expect(screen.getByLabelText("Time")).toHaveValue("930");
    await user.tab();
    expect(screen.getByLabelText("Time")).toHaveValue("09:30");
  });

  it("leaves something that is not a time for the form to complain about", async () => {
    const user = userEvent.setup();
    render(<Times />);
    await user.type(screen.getByLabelText("Time"), "25:99");
    await user.tab();
    expect(screen.getByLabelText("Time")).toHaveValue("25:99");
  });

  it("picks an hour and then minutes, and closes", async () => {
    const user = userEvent.setup();
    render(<Times />);
    await user.click(screen.getByRole("button", { name: "Pick a time" }));
    await user.click(screen.getByRole("button", { name: "14" }));
    expect(screen.getByTestId("value")).toHaveTextContent("14:00");
    await user.click(screen.getByRole("button", { name: "30" }));
    expect(screen.getByTestId("value")).toHaveTextContent("14:30");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the minutes when only the hour changes", async () => {
    const user = userEvent.setup();
    render(<Times initial="09:45" />);
    await user.click(screen.getByRole("button", { name: "Pick a time" }));
    await user.click(screen.getByRole("button", { name: "13" }));
    expect(screen.getByTestId("value")).toHaveTextContent("13:45");
  });

  it("shows the current time as chosen", async () => {
    const user = userEvent.setup();
    render(<Times initial="12:15" />);
    await user.click(screen.getByRole("button", { name: "Pick a time" }));
    const hours = within(screen.getByRole("group", { name: "Hour" }));
    const minutes = within(screen.getByRole("group", { name: "Minute" }));
    expect(hours.getByRole("button", { name: "12" })).toHaveAttribute("aria-pressed", "true");
    expect(minutes.getByRole("button", { name: "15" })).toHaveAttribute("aria-pressed", "true");
  });

  it("closes with Escape", async () => {
    const user = userEvent.setup();
    render(<Times />);
    await user.click(screen.getByRole("button", { name: "Pick a time" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
