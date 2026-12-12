import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { tapOutside } from "@/test/own";
import { DateButton, DatePanel } from "./date-field";
import { TimeButton, TimePicker, TimeWheel } from "./time-field";

function Dates({ initial = "" }) {
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(false);
  return (
    <>
      <label htmlFor="d">Date</label>
      <DateButton id="d" name="date" value={value} open={open} aria-controls="panel" onClick={() => setOpen((now) => !now)} />
      {open && (
        <DatePanel
          value={value}
          onChange={(iso) => {
            setValue(iso);
            setOpen(false);
          }}
          today="2027-03-16"
          monthHint="2027-03-15"
          onClose={() => setOpen(false)}
        />
      )}
      <output data-testid="value">{value}</output>
    </>
  );
}

function Times({ initial = "" }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="t">Time</label>
      <TimeButton id="t" name="start" value={value} open={false} aria-controls="panel" onClick={() => {}} />
      <TimeWheel value={value || "09:00"} onChange={setValue} />
      <output data-testid="value">{value}</output>
    </>
  );
}

function Picker({ onClosed = () => {} }) {
  const [open, setOpen] = useState(true);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("11:00");
  const [active, setActive] = useState<"start" | "end">("start");
  return (
    <TimePicker
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onClosed();
      }}
      active={active}
      start={start}
      end={end}
      onActive={setActive}
      onStart={setStart}
      onEnd={setEnd}
    />
  );
}

describe("DateButton and DatePanel", () => {
  it("shows a placeholder, then the chosen date in words", async () => {
    const user = userEvent.setup();
    render(<Dates />);
    expect(screen.getByRole("button", { name: /Date/ })).toHaveTextContent("Choose a date");
    await user.click(screen.getByRole("button", { name: /Date/ }));
    await user.click(screen.getByRole("button", { name: "Saturday, 20 March 2027" }));
    expect(screen.getByTestId("value")).toHaveTextContent("2027-03-20");
    expect(screen.getByRole("button", { name: /Date/ })).toHaveTextContent(/Sat.*20 Mar 2027/);
    expect(screen.queryByRole("group", { name: "Date" })).not.toBeInTheDocument();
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

  it("keeps focus on the month button so Enter can turn several months", async () => {
    const user = userEvent.setup();
    render(<Dates />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    screen.getByRole("button", { name: "Previous month" }).focus();
    await user.keyboard("{Enter}{Enter}");
    expect(screen.getByText("January 2027")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous month" })).toHaveFocus();
    expect(screen.getByTestId("value")).toHaveTextContent("");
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

  it("closes with Escape without choosing", async () => {
    const user = userEvent.setup();
    render(<Dates />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Date" })).not.toBeInTheDocument();
    expect(screen.getByTestId("value")).toHaveTextContent("");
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
    render(<Dates />);
    await user.click(screen.getByRole("button", { name: /Date/ }));
    expect(screen.getByText(/มีนาคม/)).toBeInTheDocument();
  });
});

describe("TimeButton and TimeWheel", () => {
  const hours = () => within(screen.getByRole("listbox", { name: "Hour" }));
  const minutes = () => within(screen.getByRole("listbox", { name: "Minute" }));

  it("shows a placeholder until a time is chosen", () => {
    render(<Times />);
    expect(screen.getByRole("button", { name: "Time" })).toHaveTextContent("Choose a time");
  });

  it("picks an hour and minutes by tapping them", async () => {
    const user = userEvent.setup();
    render(<Times />);
    await user.click(hours().getByRole("option", { name: "14" }));
    expect(screen.getByTestId("value")).toHaveTextContent("14:00");
    await user.click(minutes().getByRole("option", { name: "30" }));
    expect(screen.getByTestId("value")).toHaveTextContent("14:30");
    expect(screen.getByRole("button", { name: "Time" })).toHaveTextContent("14:30");
  });

  it("offers every hour of the day and a minute every five", () => {
    render(<Times />);
    expect(hours().getAllByRole("option")).toHaveLength(24);
    const labels = minutes()
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(labels).toEqual(["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"]);
  });

  it("keeps the minutes when only the hour changes", async () => {
    const user = userEvent.setup();
    render(<Times initial="09:45" />);
    await user.click(hours().getByRole("option", { name: "13" }));
    expect(screen.getByTestId("value")).toHaveTextContent("13:45");
  });

  it("marks the current time as selected", () => {
    render(<Times initial="12:15" />);
    expect(hours().getByRole("option", { name: "12" })).toHaveAttribute("aria-selected", "true");
    expect(minutes().getByRole("option", { name: "15" })).toHaveAttribute("aria-selected", "true");
  });

  it("shows the nearest five minutes for a time that is not on the grid", () => {
    render(<Times initial="09:07" />);
    expect(minutes().getByRole("option", { name: "05" })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps the exact minute when only the hour changes", async () => {
    const user = userEvent.setup();
    render(<Times initial="09:07" />);
    await user.click(hours().getByRole("option", { name: "10" }));
    expect(screen.getByTestId("value")).toHaveTextContent("10:07");
  });

  it("steps with the arrow keys", async () => {
    const user = userEvent.setup();
    render(<Times initial="09:00" />);
    screen.getByRole("listbox", { name: "Hour" }).focus();
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByTestId("value")).toHaveTextContent("11:00");
    screen.getByRole("listbox", { name: "Minute" }).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByTestId("value")).toHaveTextContent("11:05");
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(screen.getByTestId("value")).toHaveTextContent("11:00");
  });

  it("stops at the first and last hour", async () => {
    const user = userEvent.setup();
    render(<Times initial="23:00" />);
    screen.getByRole("listbox", { name: "Hour" }).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByTestId("value")).toHaveTextContent("23:00");
    await user.keyboard("{Home}");
    expect(screen.getByTestId("value")).toHaveTextContent("00:00");
  });
});

describe("TimePicker", () => {
  it("edits the start, then the end, from one place", async () => {
    const user = userEvent.setup();
    render(<Picker />);
    expect(screen.getByRole("dialog", { name: "Exam time" })).toBeInTheDocument();
    await user.click(within(screen.getByRole("listbox", { name: "Hour" })).getByRole("option", { name: "10" }));
    expect(screen.getByRole("button", { name: /^Starts/ })).toHaveTextContent("10:00");
    await user.click(screen.getByRole("button", { name: /^Ends/ }));
    await user.click(within(screen.getByRole("listbox", { name: "Hour" })).getByRole("option", { name: "12" }));
    expect(screen.getByRole("button", { name: /^Ends/ })).toHaveTextContent("12:00");
    expect(screen.getByRole("button", { name: /^Starts/ })).toHaveTextContent("10:00");
  });

  it("closes when the student taps outside it", async () => {
    const onClosed = vi.fn();
    const user = userEvent.setup();
    render(<Picker onClosed={onClosed} />);
    await tapOutside(user);
    await waitFor(() => expect(onClosed).toHaveBeenCalled());
  });

  it("closes with Escape", async () => {
    const onClosed = vi.fn();
    const user = userEvent.setup();
    render(<Picker onClosed={onClosed} />);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(onClosed).toHaveBeenCalled());
  });

  it("closes with Done and tells the page", async () => {
    const onClosed = vi.fn();
    const user = userEvent.setup();
    render(<Picker onClosed={onClosed} />);
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(onClosed).toHaveBeenCalled());
  });
});
