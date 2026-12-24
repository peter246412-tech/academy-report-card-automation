import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { getTextbook } from "@/lib/data/textbooks";
import { hasBody } from "@/lib/textbooks/areas";
import { UploadPaper } from "./upload-paper";

export const metadata: Metadata = { title: "시험지 올리기" };

export default async function NewPaperPage({
  searchParams,
}: PageProps<"/exam-papers/library/new">) {
  const [{ book: requested }, role] = await Promise.all([searchParams, getRole()]);
  const book = await getTextbook(typeof requested === "string" ? requested : "");
  if (!book || !hasBody(book.area)) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="시험지 올리기"
        description={`${book.name}의 공식 시험지에 월드프렙 로고와 학원 이름을 넣습니다. 시험지 내용은 바뀌지 않습니다.`}
        back={{ href: `/exam-papers/library?book=${book.id}`, label: book.name }}
      />
      {can(role, "papers") ? (
        <UploadPaper book={{ id: book.id, name: book.name, area: book.area }} />
      ) : (
        <ViewOnly permission="papers" what="시험지는" />
      )}
    </div>
  );
}
