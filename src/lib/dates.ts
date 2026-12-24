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

const fullDate = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "long" });

/** 2026년 12월 22일 */
export function formatFullDate(timestamp: string): string {
  return fullDate.format(new Date(timestamp));
}

const shortDateTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** 12. 22. 14:05 */
export function formatDateTime(timestamp: string): string {
  return shortDateTime.format(new Date(timestamp));
}

/** 2026-12-22 → 2026. 12. 22. */
export function formatDate(date: string | null): string {
  return date ? `${date.replaceAll("-", ". ")}.` : "";
}
