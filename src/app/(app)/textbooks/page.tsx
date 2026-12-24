import type { Metadata } from "next";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { PageHeader } from "@/components/app/page-layout";
import { Tabs } from "@/components/app/tabs";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { buttonVariants } from "@/components/ui/button";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listTextbooks } from "@/lib/data/textbooks";
import { AREA_LABELS, AREAS, hasBody, isArea } from "@/lib/textbooks/areas";

export const metadata: Metadata = { title: "교재관리" };

export default async function TextbooksPage({ searchParams }: PageProps<"/textbooks">) {
  const [{ area: requested }, role, books] = await Promise.all([
    searchParams,
    getRole(),
    listTextbooks(),
  ]);
  const area = isArea(requested) ? requested : "reading";
  const shown = books.filter((book) => book.area === area);
  const label = AREA_LABELS[area];
  const editable = can(role, "papers");
  const withPapers = hasBody(area);

  return (
    <>
      <PageHeader
        title="교재관리"
        description="등록한 교재는 반 기본 교재와 성적표의 교재 칸에서 고를 수 있습니다."
        actions={
          editable && (
            <>
              {withPapers && (
                <TermLink
                  plain
                  href={`/textbooks/upload?area=${area}`}
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  여러 교재 올리기
                </TermLink>
              )}
              <TermLink
                plain
                href={`/textbooks/new?area=${area}`}
                className={buttonVariants({ size: "lg" })}
              >
                {label} 교재 추가
              </TermLink>
            </>
          )
        }
      />
      {!editable && <ViewOnly permission="papers" what="교재는" />}
      <Tabs
        label="영역"
        tabs={AREAS.map((item) => ({
          href: `/textbooks?area=${item}`,
          label: AREA_LABELS[item],
          count: books.filter((book) => book.area === item).length,
          current: item === area,
        }))}
      />
      <DataTable>
        <thead>
          <tr>
            <Th>교재 이름</Th>
            <Th>영역</Th>
            {withPapers && (
              <>
                <Th className="text-right">본문</Th>
                <Th className="text-right">저장된 시험지</Th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {shown.map((book) => (
            <tr key={book.id}>
              <Td>
                <TermLink plain href={`/textbooks/${book.id}`}>
                  {book.name}
                </TermLink>
              </Td>
              <Td>{label}</Td>
              {withPapers && (
                <>
                  <Td className="text-right tabular-nums">
                    {book.page_count > 0 ? `${book.page_count}쪽` : "없음"}
                  </Td>
                  <Td className="text-right tabular-nums">{book.paper_count}개</Td>
                </>
              )}
            </tr>
          ))}
          {shown.length === 0 && (
            <EmptyRow colSpan={withPapers ? 4 : 2}>
              아직 {label} 교재가 없습니다.
              {editable && ` 오른쪽 위 [${label} 교재 추가]를 눌러 주세요.`}
            </EmptyRow>
          )}
        </tbody>
      </DataTable>
    </>
  );
}
