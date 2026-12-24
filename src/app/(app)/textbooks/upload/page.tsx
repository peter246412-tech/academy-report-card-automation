import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listTextbooks } from "@/lib/data/textbooks";
import { AREA_LABELS, hasBody, isArea } from "@/lib/textbooks/areas";
import { UploadBooks } from "./upload-books";

export const metadata: Metadata = { title: "여러 교재 올리기" };

export default async function UploadBooksPage({ searchParams }: PageProps<"/textbooks/upload">) {
  const [{ area: requested }, role, books] = await Promise.all([
    searchParams,
    getRole(),
    listTextbooks(),
  ]);
  const area = isArea(requested) ? requested : "reading";
  // 이름만 등록하는 영역에는 올릴 파일이 없다.
  if (!hasBody(area)) redirect(`/textbooks?area=${area}`);
  return (
    <div className="max-w-4xl">
      <PageHeader
        title={`${AREA_LABELS[area]} 여러 교재 올리기`}
        description="PDF 하나가 교재 한 권이 됩니다. 이름을 확인한 뒤 한꺼번에 올려 주세요."
        back={{ href: `/textbooks?area=${area}`, label: "교재관리" }}
      />
      {can(role, "papers") ? (
        <UploadBooks
          key={area}
          area={area}
          names={books.filter((book) => book.area === area).map((book) => book.name)}
        />
      ) : (
        <ViewOnly permission="papers" what="교재는" />
      )}
    </div>
  );
}
