import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeleteDialog } from "@/components/app/delete-dialog";
import { PageHeader, Section } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
import { buttonVariants } from "@/components/ui/button";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { getTextbook, listTextbookPages } from "@/lib/data/textbooks";
import { AREA_LABELS, hasBody } from "@/lib/textbooks/areas";
import { bodySummary, splitPages } from "@/lib/textbooks/body";
import { deleteTextbook } from "../actions";
import { AddBody } from "./add-body";
import { BookForm } from "./book-form";
import { PagePicker, PageText } from "./page-text";

export const metadata: Metadata = { title: "교재 상세" };

export default async function TextbookPage({ params, searchParams }: PageProps<"/textbooks/[id]">) {
  const [{ id }, { page: requested }] = await Promise.all([params, searchParams]);
  const book = await getTextbook(id);
  if (!book) notFound();
  const [role, pages] = await Promise.all([getRole(), listTextbookPages(id)]);
  const canEdit = can(role, "papers");
  const { used, outside } = splitPages(pages);
  const page = pages.find((item) => String(item.page_no) === requested) ?? used[0];
  const isOutside = outside.includes(page);
  const contents = [
    book.page_count > 0 && `본문 ${book.page_count}쪽`,
    book.file_name && "올린 원본 파일",
    book.paper_count > 0 && `저장된 시험지 ${book.paper_count}개`,
  ].filter(Boolean);
  const list = `/textbooks?area=${book.area}`;

  const toOption = ({ page_no, unit_no, unit_title }: (typeof pages)[number]) => ({
    page_no,
    unit_no,
    unit_title,
  });
  const pageText = page && (
    <PageText key={`${page.id}|${page.updated_at}`} page={page} canEdit={canEdit} />
  );

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="-mb-8">
        <PageHeader
          title={book.name}
          back={{ href: list, label: "교재관리" }}
          meta={<span className="text-base">{AREA_LABELS[book.area]}</span>}
          actions={
            canEdit && (
              <DeleteDialog
                label="교재 삭제"
                size="lg"
                title={`${book.name} 교재를 삭제할까요?`}
                onDelete={deleteTextbook.bind(null, book.id)}
                next={list}
              >
                {contents.length > 0
                  ? `${contents.join(", ")}${book.paper_count > 0 ? "가" : "이"} 함께 삭제됩니다. `
                  : "교재 이름을 목록에서 지웁니다. "}
                반과 성적표에 이미 적힌 교재 이름은 그대로 남습니다. 삭제한 교재는 되돌릴 수
                없습니다.
              </DeleteDialog>
            )
          }
        />
        {!canEdit && <ViewOnly permission="papers" what="교재는" />}
      </div>
      <BookForm key={book.updated_at} book={book} canEdit={canEdit} />
      {hasBody(book.area) && (
        <Section
          title="본문"
          aside={pages.length > 0 && bodySummary(pages)}
          action={
            book.file_name && (
              // 새로 만든 주소로 옮겨 가므로 미리 불러오지 않게 Link를 쓰지 않는다.
              <a
                href={`/textbooks/${book.id}/file`}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "outline" })}
              >
                원본 PDF 열기
              </a>
            )
          }
        >
          <div className="flex flex-col gap-5">
            {pages.length === 0 && (
              <p>아직 본문이 없습니다. 본문을 넣으면 이 교재로 시험지를 만들 수 있습니다.</p>
            )}
            {canEdit && <AddBody bookId={book.id} pageCount={pages.length} />}
            {page && <PagePicker label="볼 쪽" value={page.page_no} pages={used.map(toOption)} />}
            {page && !isOutside && pageText}
            {outside.length > 0 && (
              <details open={isOutside}>
                <summary className="flex min-h-11 w-fit cursor-pointer items-center rounded-lg border border-input bg-card px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  Unit 밖의 쪽 {outside.length}쪽 보기
                </summary>
                <div className="mt-4 flex flex-col gap-5">
                  <p className="text-sm">
                    표지, 차례, Review처럼 Unit에 들지 않는 쪽입니다. 시험지를 만들 때 쓰지
                    않습니다.
                    {canEdit && " 본문이 여기에 있으면 Unit 번호를 적고 저장해 주세요."}
                  </p>
                  <PagePicker
                    label="Unit 밖에서 볼 쪽"
                    value={page.page_no}
                    pages={outside.map(toOption)}
                  />
                  {isOutside && pageText}
                </div>
              </details>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
