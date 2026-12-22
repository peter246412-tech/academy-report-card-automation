const seoulDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

/** 한국 시간 기준 오늘. YYYY-MM-DD */
export function todayInSeoul(now: Date = new Date()): string {
  return seoulDate.format(now);
}

/** 2026-12-22 → 2026. 12. 22. */
export function formatDate(date: string | null): string {
  return date ? `${date.replaceAll("-", ". ")}.` : "";
}
