import type { Metadata } from "next";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { TermLink } from "@/components/app/term-link";
import { buttonVariants } from "@/components/ui/button";
import type { ClassRow } from "@/lib/classes";
import { CLASS_KIND_LABELS, CLASS_KINDS } from "@/lib/config/school";
import { listClasses } from "@/lib/data/school";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "반관리" };

export default async function ClassesPage() {
  const classes = await listClasses();
  const closed = classes.filter((item) => !item.is_active);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-xl font-semibold">반관리</h1>
      {CLASS_KINDS.map((kind) => {
        const active = classes.filter((item) => item.is_active && item.kind === kind);
        return (
          <section key={kind} aria-labelledby={kind}>
            <div className="mb-3 flex items-center gap-2">
              <h2 id={kind} className="font-semibold">
                {CLASS_KIND_LABELS[kind]}
              </h2>
              <span className="text-sm text-muted-foreground tabular-nums">{active.length}개</span>
              <TermLink
                plain
                href={`/classes/new?kind=${kind}`}
                className={buttonVariants({ variant: "outline", className: "ml-auto" })}
              >
                {CLASS_KIND_LABELS[kind]} 만들기
              </TermLink>
            </div>
            <DataTable>
              <thead>
                <tr>
                  <Th>반 이름</Th>
                  <Th>레벨</Th>
                  <Th>요일</Th>
                  <Th>시간</Th>
                  <Th>담당 선생님</Th>
                  <Th className="text-right">인원</Th>
                  <Th>Vocabulary</Th>
                  <Th>Writing·Grammar</Th>
                  <Th>Reading·Listening</Th>
                </tr>
              </thead>
              <tbody>
                {active.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/60">
                    <Td>
                      <TermLink href={`/classes/${item.id}`}>{item.name}</TermLink>
                    </Td>
                    <Td>{item.level_name}</Td>
                    <Td>{item.days}</Td>
                    <Td className="tabular-nums">{item.time_slot}</Td>
                    <Td>{item.teacher_name}</Td>
                    <Td className="text-right tabular-nums">
                      <Headcount item={item} />
                    </Td>
                    <Td>{item.default_vocab_book}</Td>
                    <Td>{item.default_wg_book}</Td>
                    <Td>{item.default_rl_book}</Td>
                  </tr>
                ))}
                {active.length === 0 && (
                  <EmptyRow colSpan={9}>운영 중인 {CLASS_KIND_LABELS[kind]}이 없습니다.</EmptyRow>
                )}
              </tbody>
            </DataTable>
          </section>
        );
      })}

      {closed.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">폐강한 반 {closed.length}개</summary>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {closed.map((item) => (
              <li key={item.id}>
                <TermLink href={`/classes/${item.id}`}>{item.name}</TermLink>{" "}
                <span className="text-muted-foreground">
                  {CLASS_KIND_LABELS[item.kind]} · {formatDate(item.closed_at)} 폐강
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Headcount({ item }: { item: ClassRow }) {
  return (
    <>
      {item.enrolled_count}명
      {item.paused_count > 0 && (
        <span className="text-muted-foreground"> (휴원 {item.paused_count})</span>
      )}
    </>
  );
}
