import { addDays, parseISO } from "./dates";
import type { ExamEntry } from "./exams";

export type WeekStart = 0 | 1;

export interface CalendarDay {
  iso: string;
  entries: ExamEntry[];
}

function offsetInWeek(iso: string, weekStart: WeekStart) {
  const day = parseISO(iso).getUTCDay();
  return weekStart === 1 ? (day + 6) % 7 : day;
}

export function buildWeeks(entries: ExamEntry[], weekStart: WeekStart = 0): CalendarDay[][] {
  if (!entries.length) return [];
  const dates = entries.map((entry) => entry.date).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  const start = addDays(first, -offsetInWeek(first, weekStart));
  const end = addDays(last, 6 - offsetInWeek(last, weekStart));
  const weeks: CalendarDay[][] = [];
  for (let weekFirst = start; weekFirst <= end; weekFirst = addDays(weekFirst, 7)) {
    weeks.push(
      Array.from({ length: 7 }, (_, index) => {
        const iso = addDays(weekFirst, index);
        return { iso, entries: entries.filter((entry) => entry.date === iso) };
      }),
    );
  }
  return weeks;
}
