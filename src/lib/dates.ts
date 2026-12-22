const seoulDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

/** 한국 시간 기준 오늘. YYYY-MM-DD */
export function todayInSeoul(now: Date = new Date()): string {
  return seoulDate.format(now);
}

const longDate = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
  weekday: "long",
});

/** 12월 22일 화요일 */
export function formatLongDate(date: Date): string {
  return longDate.format(date);
}

/** 2026-12-22 → 2026. 12. 22. */
export function formatDate(date: string | null): string {
  return date ? `${date.replaceAll("-", ". ")}.` : "";
}
