import { afterEach, describe, expect, it, vi } from "vitest";
import { response } from "@/test/factories";
import { ApiError, errorFromResponse, fetchExams } from "./api";

afterEach(() => vi.unstubAllGlobals());

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("errorFromResponse", () => {
  it.each([
    [401, { detail: "invalid_credentials" }, "invalid_credentials"],
    [502, { detail: "myku_unavailable" }, "myku_unavailable"],
    [503, { detail: "login_disabled" }, "login_disabled"],
    [503, { detail: "database_unavailable" }, "database_unavailable"],
    [422, { detail: "invalid_request" }, "invalid_request"],
  ])("maps %i %j to %s", async (status, body, kind) => {
    expect((await errorFromResponse(reply(status, body))).kind).toBe(kind);
  });

  it("falls back to the status when the body is not understood", async () => {
    expect((await errorFromResponse(new Response("boom", { status: 502 }))).kind).toBe(
      "myku_unavailable",
    );
    expect((await errorFromResponse(new Response("boom", { status: 500 }))).kind).toBe("unknown");
  });
});

describe("fetchExams", () => {
  it("posts the credentials as JSON and returns the schedule", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, response()));
    vi.stubGlobal("fetch", fetchMock);
    const data = await fetchExams("b6810200000", "secret");
    expect(data.term).toBe("2569/2");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/exams");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ username: "b6810200000", password: "secret" });
  });

  it("raises a typed error for a wrong password", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(401, { detail: "invalid_credentials" })));
    await expect(fetchExams("u", "p")).rejects.toMatchObject({ kind: "invalid_credentials" });
  });

  it("raises a network error when the request cannot be made", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const error = await fetchExams("u", "p").catch((caught) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.kind).toBe("network");
  });
});
