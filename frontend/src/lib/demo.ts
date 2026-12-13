import type { ExamsResponse } from "./types";

export const DEMO_PATH = "/demo";
export const DEMO_TODAY = "2027-03-12";

export function isDemoPage() {
  return location.pathname.replace(/\/+$/, "") === DEMO_PATH;
}

export function isDemo() {
  return Boolean(import.meta.env.VITE_DEMO) || isDemoPage();
}

export async function loadSample(): Promise<ExamsResponse> {
  const { sampleResponse } = await import("@/dev/sample");
  return sampleResponse();
}
