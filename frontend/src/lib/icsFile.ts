import type { TFunction } from "i18next";
import type { Lang } from "./dates";
import { needsCheck, type ExamEntry } from "./exams";
import { courseName } from "./names";
import type { ExamType } from "./types";

export interface IcsEvent {
  key: string;
  summary: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  location: string;
  description: string;
}

export interface IcsRequest {
  name: string;
  events: IcsEvent[];
}

interface Options {
  term: string;
  type: ExamType;
  lang: Lang;
  draftIds: Set<number>;
  t: TFunction;
}

function eventKey(entry: ExamEntry, term: string, seen: Map<string, number>) {
  if (entry.own) return `own|${entry.ownId ?? entry.key}`;
  const base = [term, entry.examType, entry.code, entry.sectionCode, entry.sectionType].join("|");
  const count = (seen.get(base) ?? 0) + 1;
  seen.set(base, count);
  return count === 1 ? base : `${base}#${count}`;
}

function describe(entry: ExamEntry, draftIds: Set<number>, t: TFunction) {
  const lines: string[] = [];
  if (!entry.own && entry.sectionCode) {
    const kind = entry.sectionType.toLowerCase().startsWith("lab") ? t("exams.laboratory") : t("exams.lecture");
    lines.push(`${t("exams.section", { section: entry.sectionCode })} · ${kind}`);
  }
  if (entry.contactInstructor) lines.push(t("ics.contact"));
  else if (needsCheck(entry)) lines.push(t("ics.check"));
  if (entry.documentIds.some((id) => draftIds.has(id))) lines.push(t("ics.draft"));
  if (entry.own) lines.push(t("ics.own"));
  if (entry.note) lines.push(entry.note);
  return lines.join("\n");
}

export function buildIcsRequest(entries: ExamEntry[], { term, type, lang, draftIds, t }: Options): IcsRequest {
  const seen = new Map<string, number>();
  const typeLabel = t(`exams.${type}`);
  return {
    name: t("ics.name", { type: typeLabel, term }),
    events: entries.map((entry) => {
      const title = courseName(entry, lang, entry.code);
      const label = [entry.code, title].filter((part, index, all) => part && all.indexOf(part) === index).join(" ");
      return {
        key: eventKey(entry, term, seen),
        summary: `${label} (${typeLabel})`,
        exam_date: entry.date,
        start_time: entry.start,
        end_time: entry.end,
        location: entry.rooms.join(" / "),
        description: describe(entry, draftIds, t),
      };
    }),
  };
}

export class IcsError extends Error {}

export async function fetchIcs(request: IcsRequest): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch("/api/ics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
  } catch {
    throw new IcsError("network");
  }
  if (!response.ok) throw new IcsError(String(response.status));
  return response.blob();
}

export function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
