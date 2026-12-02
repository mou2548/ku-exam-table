import { addDays, parseISO } from "./dates";

export interface MonthCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

export const SLOTS = [
  { start: "09:00", end: "11:00" },
  { start: "12:00", end: "14:00" },
  { start: "14:30", end: "16:30" },
] as const;

const pad = (value: number) => String(value).padStart(2, "0");

export function monthStart(iso: string) {
  return `${iso.slice(0, 7)}-01`;
}

export function daysInMonth(iso: string) {
  const [year, month] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function shiftMonth(iso: string, delta: number) {
  const [year, month] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 10);
}

export function sameDayInMonth(iso: string, delta: number) {
  const first = shiftMonth(iso, delta);
  const day = Math.min(Number(iso.slice(8)), daysInMonth(first));
  return `${first.slice(0, 8)}${pad(day)}`;
}

export function monthGrid(iso: string): MonthCell[] {
  const first = monthStart(iso);
  const start = addDays(first, -parseISO(first).getUTCDay());
  const month = first.slice(5, 7);
  return Array.from({ length: 42 }, (_, index) => {
    const day = addDays(start, index);
    return { iso: day, day: Number(day.slice(8)), inMonth: day.slice(5, 7) === month };
  });
}

export function nearestStep(minute: number, step = 5) {
  return Math.min(60 - step, Math.round(minute / step) * step);
}

export function parseTime(input: string): string | null {
  const text = input.trim();
  let hours: number;
  let minutes: number;
  const split = /^(\d{1,2})[:.](\d{1,2})$/.exec(text);
  const hourOnly = /^(\d{1,2})$/.exec(text);
  const packed = /^(\d{3,4})$/.exec(text);
  if (split) {
    hours = Number(split[1]);
    minutes = Number(split[2]);
  } else if (hourOnly) {
    hours = Number(hourOnly[1]);
    minutes = 0;
  } else if (packed) {
    const digits = packed[1].padStart(4, "0");
    hours = Number(digits.slice(0, 2));
    minutes = Number(digits.slice(2));
  } else return null;
  if (hours > 23 || minutes > 59) return null;
  return `${pad(hours)}:${pad(minutes)}`;
}

export function addMinutes(time: string, extra: number): string | null {
  const parsed = parseTime(time);
  if (!parsed) return null;
  const total = Number(parsed.slice(0, 2)) * 60 + Number(parsed.slice(3)) + extra;
  if (total < 0 || total >= 24 * 60) return null;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
