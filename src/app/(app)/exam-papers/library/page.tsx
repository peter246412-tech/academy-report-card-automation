import type { Metadata } from "next";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { PageHeader, Section } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { buttonVariants } from "@/components/ui/button";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listExamPapers } from "@/lib/data/exam-papers";
import { listTextbooks } from "@/lib/data/textbooks";
import { formatFullDate } from "@/lib/dates";
import { AREA_LABELS } from "@/lib/textbooks/areas";
import { paperTitle } from "@/lib/textbooks/papers";
import { cn } from "@/lib/utils";
import { AreaTabs } from "../area-tabs";

export const metadata: Metadata = { title: "시험지 보관함" };

export default async function LibraryPage({ searchParams }: PageProps<"/exam-papers/library">) {
  const [{ book: requested }, role, all] = await Promise.all([
    searchParams,
    getRole(),
    listTextbooks(),
  ]);
  const groups = (["reading", "grammar"] as const)
    .map((area) => ({ area, books: all.filter((book) => book.area === area) }))
    .filter((group) => group.books.length > 0);
  const books = groups.flatMap((group) => group.books);
  const book = books.find((item) => item.id === requested) ?? books[0];
  const papers = book ? await listExamPapers(book.id) : [];
  const editable = can(role, "papers");

  return (
    <>
      <PageHeader
        title="시험지 만들기"
        description="Reading과 Grammar 시험지는 교재마다 모아 두고 다시 꺼내 씁니다."
        actions={
          editable &&
          book && (
            <TermLink
              plain
              href={`/exam-papers/library/new?book=${book.id}`}
              className={buttonVariants({ size: "lg" })}
            >
              시험지 올리기
            </TermLink>
          )
        }
      />
      <AreaTabs current="library" />
      {!editable && <ViewOnly permission="papers" what="시험지는" />}
      {!book ? (
        <p className="rounded-xl border bg-card px-6 py-8">
          아직 Reading·Grammar 교재가 없습니다. 왼쪽 메뉴의{" "}
          <TermLink href="/textbooks">교재관리</TermLink>에서 교재를 먼저 추가해 주세요.
        </p>
      ) : (
        <>
          <nav aria-label="교재" className="mb-8 flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group.area} className="flex flex-col gap-2 sm:flex-row sm:gap-4">
                <h2 className="shrink-0 font-semibold sm:w-20 sm:pt-2">
                  {AREA_LABELS[group.area]}
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {group.books.map((item) => (
                    <li key={item.id}>
                      <TermLink
                        plain
                        href={`/exam-papers/library?book=${item.id}`}
                        aria-current={item.id === book.id ? "page" : undefined}
                        className={cn(
                          "flex h-11 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors md:h-10",
                          item.id === book.id
                            ? "border-gold bg-notice font-semibold"
                            : "bg-card hover:border-gold",
                        )}
                      >
                        {item.name}
                        <span className="font-normal text-secondary-foreground tabular-nums">
                          {item.paper_count}
                        </span>
                      </TermLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          <Section title={book.name} aside={`${papers.length}개`}>
            <DataTable>
              <thead>
                <tr>
                  <Th>범위와 이름</Th>
                  <Th>종류</Th>
                  <Th>올린 날</Th>
                </tr>
              </thead>
              <tbody>
                {papers.map((paper) => (
                  <tr key={paper.id}>
                    <Td>
                      <TermLink plain href={`/exam-papers/library/${paper.id}`}>
                        {paperTitle(book.area, paper)}
                      </TermLink>
                    </Td>
                    <Td>
                      <span className="rounded-sm bg-success px-1.5 py-0.5 text-success-foreground">
                        공식
                      </span>
                    </Td>
                    <Td className="tabular-nums">{formatFullDate(paper.created_at)}</Td>
                  </tr>
                ))}
                {papers.length === 0 && (
                  <EmptyRow colSpan={3}>
                    이 교재의 시험지가 아직 없습니다.
                    {editable &&
                      " 공식 시험지 파일이 있으면 오른쪽 위 [시험지 올리기]를 눌러 주세요."}
                  </EmptyRow>
                )}
              </tbody>
            </DataTable>
          </Section>
        </>
      )}
    </>
  );
}
