import type { Metadata } from "next";
import { TermLink } from "@/components/app/term-link";
import { HOME_SHORTCUTS } from "@/lib/config/navigation";
import { listStudents } from "@/lib/data/school";
import { todayInSeoul } from "@/lib/dates";

export const metadata: Metadata = { title: "홈" };

export default async function HomePage() {
  const students = await listStudents();
  const month = todayInSeoul().slice(0, 7);
  const enrolled = students.filter((student) => student.status === "enrolled").length;
  const joined = students.filter((student) => student.enrolled_at.startsWith(month)).length;
  const left = students.filter((student) => student.withdrawn_at?.startsWith(month)).length;

  return (
    <>
      <header className="mb-8 border-b pb-6">
        <h1 className="font-heading text-[1.75rem] leading-tight font-semibold md:text-4xl">
          안녕하세요, 선생님
        </h1>
        <p className="mt-3 text-secondary-foreground tabular-nums">
          재원생 {enrolled}명 · 이번 달 신입 {joined}명 · 퇴원 {left}명
        </p>
      </header>
      <ul aria-label="바로가기" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {HOME_SHORTCUTS.map((item) => (
          <li key={item.href}>
            <TermLink
              plain
              href={item.href}
              className="flex h-full min-h-32 flex-col rounded-xl border bg-card p-5 transition-colors hover:border-gold"
            >
              <span className="font-heading text-lg font-semibold">{item.label}</span>
              <span className="mt-2 text-sm text-muted-foreground">{item.description}</span>
            </TermLink>
          </li>
        ))}
      </ul>
    </>
  );
}
