import type { TFunction } from "i18next";
import { courseName, sectionLabel } from "./course";
import type { Lang } from "./dates";
import { needsCheck, type ExamEntry } from "./exams";
import type { ExamType } from "./types";

interface IcsEvent {
  key: string;
  summary: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  location: string;
  description: string;
}

interface IcsRequest {
  name: string;
  events: IcsEvent[];
}

interface Options {
  term: string;
  type: ExamType;
  lang: Lang;
  t: TFunction;
  sample?: boolean;
}

function eventKey(entry: ExamEntry, term: string, seen: Map<string, number>) {
  if (entry.kind === "own") return `own|${entry.ownId}`;
  const base = [term, entry.examType, entry.code, entry.sectionCode, entry.sectionType].join("|");
  const count = (seen.get(base) ?? 0) + 1;
  seen.set(base, count);
  return count === 1 ? base : `${base}#${count}`;
}

function describe(entry: ExamEntry, t: TFunction) {
  const lines: string[] = [];
  if (entry.kind === "official") {
    if (entry.sectionCode) lines.push(`${t("exams.section", { section: entry.sectionCode })} · ${sectionLabel(entry.sectionType, t)}`);
    if (entry.contactInstructor) lines.push(t("ics.contact"));
    else if (needsCheck(entry)) lines.push(t("ics.check"));
  } else if (entry.original) {
    const { original } = entry;
    lines.push(t("ics.edited", { when: `${original.date} ${original.start} ${t("exams.to")} ${original.end}` }));
  } else lines.push(t("ics.own"));
  if (entry.note) lines.push(entry.note);
  return lines.join("\n");
}

export function buildIcsRequest(entries: ExamEntry[], { term, type, lang, t, sample = false }: Options): IcsRequest {
  const seen = new Map<string, number>();
  const typeLabel = t(`exams.${type}`);
  const prefix = sample ? `[${t("demo.tag")}] ` : "";
  return {
    name: prefix + t("ics.name", { type: typeLabel, term }),
    events: entries.map((entry) => {
      const title = courseName(entry, lang, entry.code);
      const label = [entry.code, title].filter((part, index, all) => part && all.indexOf(part) === index).join(" ");
      return {
        key: eventKey(entry, term, seen),
        summary: `${prefix}${label} (${typeLabel})`,
        exam_date: entry.date,
        start_time: entry.start,
        end_time: entry.end,
        location: entry.rooms.join(" / "),
        description: describe(entry, t),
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
