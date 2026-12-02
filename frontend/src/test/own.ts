import { expect } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";

export const OWNER = "6810200000";

type User = ReturnType<typeof userEvent.setup>;

const LONG = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export async function pickDate(user: User, iso: string) {
  await user.click(screen.getByRole("button", { name: /^Date/ }));
  const label = LONG.format(new Date(`${iso}T00:00:00Z`)).replace(/^(\w+) /, "$1, ");
  await user.click(screen.getByRole("button", { name: new RegExp(`^${label}(, \\d+ exams?)?$`) }));
}

export async function pickTime(user: User, label: "Starts" | "Ends", time: string) {
  const [hour, minute] = time.split(":");
  await user.click(screen.getByRole("button", { name: label }));
  await user.click(within(screen.getByRole("listbox", { name: "Hour" })).getByRole("option", { name: hour }));
  await user.click(within(screen.getByRole("listbox", { name: "Minute" })).getByRole("option", { name: minute }));
  await user.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
}

export async function tapOutside(user: User) {
  const overlays = document.querySelectorAll('[data-slot="dialog-overlay"]');
  await user.click(overlays[overlays.length - 1] ?? document.body);
}
