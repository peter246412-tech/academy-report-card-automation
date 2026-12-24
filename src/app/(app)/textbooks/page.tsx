import type { Metadata } from "next";
import { DataTable, EmptyRow, Td, Th } from "@/components/app/data-table";
import { PageHeader } from "@/components/app/page-layout";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { buttonVariants } from "@/components/ui/button";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listTextbooks } from "@/lib/data/textbooks";
import { AREA_LABELS, AREAS, hasBody, isArea } from "@/lib/textbooks/areas";
import { cn } from "@/lib/utils";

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
  const withTemplate = hasBody(area);

  return (
    <>
      <PageHeader
        title="교재관리"
        description="등록한 교재는 반 기본 교재와 성적표의 교재 칸에서 고를 수 있습니다."
        actions={
          editable && (
            <TermLink
              plain
              href={`/textbooks/new?area=${area}`}
              className={buttonVariants({ size: "lg" })}
            >
              {label} 교재 추가
            </TermLink>
          )
        }
      />
      {!editable && <ViewOnly permission="papers" what="교재는" />}
      <nav aria-label="영역" className="-mt-2 mb-6 flex flex-wrap gap-x-6 border-b">
        {AREAS.map((item) => (
          <TermLink
            key={item}
            plain
            href={`/textbooks?area=${item}`}
            aria-current={item === area ? "page" : undefined}
            className={cn(
              "-mb-px flex h-11 items-center gap-1.5 border-b-2 text-base",
              item === area
                ? "border-gold font-semibold"
                : "border-transparent text-secondary-foreground hover:text-foreground",
            )}
          >
            {AREA_LABELS[item]}
            <span className="text-sm font-normal text-secondary-foreground tabular-nums">
              {books.filter((book) => book.area === item).length}
            </span>
          </TermLink>
        ))}
      </nav>
      <DataTable>
        <thead>
          <tr>
            <Th>교재 이름</Th>
            <Th>영역</Th>
            {withTemplate && <Th>기본 시험 양식</Th>}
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
              {withTemplate && <Td>{book.template_name ?? "정하지 않음"}</Td>}
            </tr>
          ))}
          {shown.length === 0 && (
            <EmptyRow colSpan={withTemplate ? 3 : 2}>
              아직 {label} 교재가 없습니다.
              {editable && ` 오른쪽 위 [${label} 교재 추가]를 눌러 주세요.`}
            </EmptyRow>
          )}
        </tbody>
      </DataTable>
    </>
  );
}
