import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeleteDialog } from "@/components/app/delete-dialog";
import { PageHeader } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { getExamPaper } from "@/lib/data/exam-papers";
import { getOutputSettings, listOutputImages } from "@/lib/data/settings";
import { getTextbook } from "@/lib/data/textbooks";
import { paperTitle } from "@/lib/textbooks/papers";
import { deleteExamPaper } from "../actions";
import { CopyPaper, EditPaper } from "./paper-actions";
import { PaperPreview } from "./paper-preview";

type Props = PageProps<"/exam-papers/library/[id]">;

async function load(id: string) {
  const paper = await getExamPaper(id);
  const book = paper && (await getTextbook(paper.textbook_id));
  return book && { paper, book, title: paperTitle(book.area, paper) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load((await params).id);
  return { title: found ? `${found.book.name} ${found.title}` : "시험지" };
}

export default async function PaperPage({ params }: Props) {
  const [found, role, settings, images] = await Promise.all([
    params.then(({ id }) => load(id)),
    getRole(),
    getOutputSettings(),
    listOutputImages(),
  ]);
  if (!found) notFound();
  const { paper, book, title } = found;
  const list = `/exam-papers/library?book=${book.id}`;

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={title}
          description={book.name}
          back={{ href: list, label: "시험지 목록" }}
          meta={
            <span className="rounded-sm bg-success px-2 py-1 text-sm text-success-foreground">
              공식
            </span>
          }
          actions={
            can(role, "papers") && (
              <>
                <EditPaper key={paper.updated_at} area={book.area} paper={paper} />
                <CopyPaper id={paper.id} />
                <DeleteDialog
                  label="삭제"
                  size="lg"
                  title={`${title} 시험지를 삭제할까요?`}
                  onDelete={deleteExamPaper.bind(null, paper.id)}
                  next={list}
                >
                  {book.name} 시험지 목록에서 지우고 올린 파일도 삭제합니다. 복제한 시험지는 그대로
                  남습니다. 삭제한 시험지는 되돌릴 수 없습니다.
                </DeleteDialog>
              </>
            )
          }
        />
        {!can(role, "papers") && <ViewOnly permission="papers" what="시험지는" />}
      </div>
      <PaperPreview
        key={paper.updated_at}
        source={`/exam-papers/library/${paper.id}/file`}
        fileName={`${book.name} ${title}`}
        schoolName={settings.value.schoolName}
        logo={images.logo ?? "/report-logo.png"}
        nameFields={paper.name_fields}
        shrink={paper.shrink}
      />
    </>
  );
}
