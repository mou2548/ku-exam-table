export const MISSING_ID = "missing";
export const VERSIONS_ID = "versions";

export const MISSING_HREF = `#${MISSING_ID}`;
export const VERSIONS_HREF = `#${VERSIONS_ID}`;

export const dayId = (iso: string) => `day-${iso}`;
export const dayHref = (iso: string) => `#${dayId(iso)}`;

export const examId = (key: string) => `exam-${key.replace(/[^a-zA-Z0-9]+/g, "-")}`;
export const examHref = (key: string) => `#${examId(key)}`;
