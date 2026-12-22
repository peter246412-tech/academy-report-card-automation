import type { Metadata } from "next";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { TermLink } from "@/components/app/term-link";
import { CLASS_KIND_LABELS, CLASS_KINDS } from "@/lib/config/school";
import { listClasses, listStudents } from "@/lib/data/school";
import { todayInSeoul } from "@/lib/dates";

export const metadata: Metadata = { title: "홈" };

export default async function HomePage() {
  const [students, classes] = await Promise.all([listStudents(), listClasses()]);
  const month = todayInSeoul().slice(0, 7);
  const enrolled = students.filter((student) => student.status === "enrolled");
  const active = classes.filter((item) => item.is_active);
  const unassigned = enrolled.filter((student) => !student.regular_class_id).length;

  const stats = [
    { label: "재원생", value: `${enrolled.length}명`, href: "/students" },
    {
      label: "이번 달 신입",
      value: `${students.filter((s) => s.enrolled_at.startsWith(month)).length}명`,
      href: "/students?status=all&sort=enrolled&desc=1",
    },
    {
      label: "이번 달 퇴원",
      value: `${students.filter((s) => s.withdrawn_at?.startsWith(month)).length}명`,
      href: "/students?status=withdrawn",
    },
    { label: "운영 중인 반", value: `${active.length}개`, href: "/classes" },
  ];

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-xl font-semibold">홈</h1>

      <section aria-label="학생 현황">
        <dl className="grid grid-cols-2 gap-x-8 gap-y-5 sm:flex sm:gap-x-12">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col">
              <dt className="text-sm text-muted-foreground">{stat.label}</dt>
              <dd className="mt-0.5 text-2xl font-semibold tabular-nums">
                <TermLink plain href={stat.href} className="underline-offset-4 hover:underline">
                  {stat.value}
                </TermLink>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="todo">
        <h2 id="todo" className="mb-2 font-semibold">
          할 일
        </h2>
        <p className="text-sm">
          {unassigned > 0 ? (
            <TermLink href="/students?class=none">정규반이 없는 재원생 {unassigned}명</TermLink>
          ) : (
            <span className="text-muted-foreground">모든 재원생이 정규반에 배정되어 있습니다.</span>
          )}
        </p>
      </section>

      <section aria-label="반별 인원" className="grid items-start gap-8 lg:grid-cols-2">
        {CLASS_KINDS.map((kind) => {
          const rows = active.filter((item) => item.kind === kind);
          return (
            <div key={kind}>
              <h2 className="mb-3 font-semibold">{CLASS_KIND_LABELS[kind]} 인원</h2>
              <DataTable>
                <thead>
                  <tr>
                    <Th>반</Th>
                    <Th>요일·시간</Th>
                    <Th className="text-right">재원생</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/60">
                      <Td>
                        <TermLink href={`/classes/${item.id}`}>{item.name}</TermLink>
                      </Td>
                      <Td className="tabular-nums">
                        {[item.days, item.time_slot].filter(Boolean).join(" ")}
                      </Td>
                      <Td className="text-right tabular-nums">{item.enrolled_count}명</Td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <EmptyRow colSpan={3}>
                      <TermLink href={`/classes/new?kind=${kind}`}>
                        {CLASS_KIND_LABELS[kind]} 만들기
                      </TermLink>
                    </EmptyRow>
                  )}
                </tbody>
              </DataTable>
            </div>
          );
        })}
      </section>
    </div>
  );
}
