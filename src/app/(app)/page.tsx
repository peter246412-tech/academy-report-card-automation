import type { Metadata } from "next";
import { TermLink } from "@/components/app/term-link";
import { HOME_SHORTCUTS } from "@/lib/config/navigation";
import { listStudents } from "@/lib/data/school";
import { todayInSeoul } from "@/lib/dates";

export const metadata: Metadata = { title: "홈" };

export default async function HomePage() {
  const students = await listStudents();
  const month = todayInSeoul().slice(0, 7);
  const monthLabel = `${Number(month.slice(5))}월`;
  const enrolled = students.filter((student) => student.status === "enrolled").length;
  const joined = students.filter((student) => student.enrolled_at.startsWith(month)).length;
  const left = students.filter((student) => student.withdrawn_at?.startsWith(month)).length;

  return (
    <>
      <header className="mb-8 border-b pb-8 md:mt-12 md:mb-11 md:pb-9">
        <h1 className="font-heading text-[1.75rem] leading-tight font-semibold tracking-tight md:text-4xl">
          안녕하세요, 선생님
        </h1>
        <p className="mt-4 text-[0.9375rem] text-secondary-foreground tabular-nums">
          재원생 {enrolled}명 · {monthLabel} 신입 {joined}명 · {monthLabel} 퇴원 {left}명
        </p>
      </header>
      {/* 칸 사이의 1px 틈으로 테두리 색이 보여 구분선이 된다. */}
      <ul
        aria-label="바로가기"
        className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4"
      >
        {HOME_SHORTCUTS.map((item) => (
          <li key={item.href}>
            <TermLink
              plain
              href={item.href}
              className="flex h-full flex-col bg-card px-6 py-7 transition-colors hover:bg-notice focus-visible:-outline-offset-4 md:min-h-31"
            >
              <span className="font-heading text-[1.1875rem] leading-tight font-semibold tracking-tight whitespace-nowrap">{item.label}</span>
              <span className="mt-2 text-[0.8125rem] text-muted-foreground">
                {item.description}
              </span>
            </TermLink>
          </li>
        ))}
      </ul>
    </>
  );
}
