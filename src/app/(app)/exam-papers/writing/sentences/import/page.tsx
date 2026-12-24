import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listSentences } from "@/lib/data/writing";
import { sortUnits } from "@/lib/writing/units";
import { SentenceImport } from "./sentence-import";

export const metadata: Metadata = { title: "문장 파일 가져오기" };

export default async function SentenceImportPage() {
  const [role, sentences] = await Promise.all([getRole(), listSentences()]);
  return (
    <>
      <PageHeader
        title="문장 파일 가져오기"
        description="Alpha 단계별 문장 Word 파일(.docx)을 읽어 단원별로 나눕니다."
        back={{ href: "/exam-papers/writing/sentences", label: "문장 은행" }}
      />
      {can(role, "papers") ? (
        <SentenceImport
          existing={sentences.map(({ unit, korean }) => ({ unit, korean }))}
          existingUnits={sortUnits(sentences.map((item) => item.unit))}
        />
      ) : (
        <ViewOnly permission="papers" what="문장은" />
      )}
    </>
  );
}
