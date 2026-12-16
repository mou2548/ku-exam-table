import { vi } from "vitest";
import type { OwnExam } from "@/lib/own";

export const TOKEN = "test-token";

export interface OwnJson {
  id: string;
  term: string;
  exam_type: string;
  title: string;
  code: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  room: string;
  note: string;
  course_id: string | null;
  course_suffix: string | null;
  sections?: string[];
  part?: "lect" | "lab" | null;
}

export interface OwnCall {
  method: string;
  path: string;
  token: string | null;
  body: Record<string, unknown> | null;
}

type Method = "GET" | "PUT" | "DELETE";
export type Failure = "unauthorized" | "server" | "network" | "too_many";

interface Options {
  token?: string;
  fallback?: (url: string, init: RequestInit) => Promise<Response>;
}

function toJson(exam: OwnExam): OwnJson {
  return {
    id: exam.id,
    term: exam.term,
    exam_type: exam.examType,
    title: exam.title,
    code: exam.code,
    exam_date: exam.date,
    start_time: exam.start,
    end_time: exam.end,
    room: exam.room,
    note: exam.note,
    course_id: exam.courseId ?? null,
    course_suffix: exam.courseId ? (exam.suffix ?? null) : null,
    sections: exam.courseId ? (exam.sections ?? []) : [],
    part: exam.courseId ? (exam.part ?? null) : null,
  };
}

function fromJson(json: OwnJson): OwnExam {
  return {
    id: json.id,
    term: json.term,
    examType: json.exam_type as OwnExam["examType"],
    title: json.title,
    code: json.code,
    date: json.exam_date,
    start: json.start_time,
    end: json.end_time,
    room: json.room,
    note: json.note,
    ...(json.course_id ? { courseId: json.course_id, suffix: json.course_suffix } : {}),
    ...(json.course_id && json.sections?.length ? { sections: json.sections } : {}),
    ...(json.course_id && json.part ? { part: json.part } : {}),
  };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export function installFakeOwnServer({ token = TOKEN, fallback }: Options = {}) {
  const store = new Map<string, OwnJson>();
  const calls: OwnCall[] = [];
  const failures: { method: Method | null; kind: Failure }[] = [];
  let gate: Promise<void> | null = null;
  let release: () => void = () => {};

  async function handle(input: string, init: RequestInit = {}) {
    const url = new URL(input, "http://localhost");
    if (!url.pathname.startsWith("/api/own")) {
      return fallback ? fallback(input, init) : json(404, { detail: "not_found" });
    }
    const method = (init.method ?? "GET") as Method;
    const header = new Headers(init.headers).get("Authorization");
    calls.push({
      method,
      path: url.pathname + url.search,
      token: header?.replace(/^Bearer /, "") ?? null,
      body: typeof init.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : null,
    });
    if (gate) await gate;
    const failure = failures.find((item) => item.method === null || item.method === method);
    if (failure?.kind === "network") throw new TypeError("Failed to fetch");
    if (failure?.kind === "unauthorized") return json(401, { detail: "invalid_token" });
    if (failure?.kind === "too_many") return json(422, { detail: "too_many" });
    if (failure) return json(500, { detail: "boom" });
    if (header !== `Bearer ${token}`) return json(401, { detail: "invalid_token" });

    const id = decodeURIComponent(url.pathname.slice("/api/own/".length));
    if (method === "GET") return json(200, { exams: [...store.values()] });
    if (method === "PUT") {
      if (!store.has(id) && store.size >= 200) return json(422, { detail: "too_many" });
      const saved = { id, ...(JSON.parse(init.body as string) as Omit<OwnJson, "id">) };
      store.set(id, saved);
      return json(200, saved);
    }
    const term = url.searchParams.get("term");
    if (url.pathname === "/api/own") {
      for (const [key, value] of store) if (term === null || value.term === term) store.delete(key);
    } else {
      store.delete(id);
    }
    return new Response(null, { status: 204 });
  }

  vi.stubGlobal("fetch", vi.fn(handle));

  return {
    calls,
    seed(exams: OwnExam[]) {
      for (const exam of exams) store.set(exam.id, toJson(exam));
    },
    list: () => [...store.values()].map(fromJson),
    raw: () => [...store.values()],
    fail(kind: Failure, method: Method | null = null) {
      failures.push({ method, kind });
    },
    recover() {
      failures.length = 0;
    },
    pause() {
      gate = new Promise<void>((resolve) => (release = resolve));
    },
    resume() {
      gate = null;
      release();
    },
    callsTo: (method: Method) => calls.filter((call) => call.method === method),
  };
}

export type FakeOwnServer = ReturnType<typeof installFakeOwnServer>;
