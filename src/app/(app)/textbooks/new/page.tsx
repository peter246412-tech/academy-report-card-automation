import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listTemplates } from "@/lib/data/textbooks";
import { AREA_LABELS, isArea } from "@/lib/textbooks/areas";
import { NewTextbook } from "./new-textbook";

export const metadata: Metadata = { title: "교재 추가" };

export default async function NewTextbookPage({ searchParams }: PageProps<"/textbooks/new">) {
  const [{ area: requested }, role, templates] = await Promise.all([
    searchParams,
    getRole(),
    listTemplates(),
  ]);
  const area = isArea(requested) ? requested : "reading";
  return (
    <div className="max-w-3xl">
      <PageHeader
        title={`${AREA_LABELS[area]} 교재 추가`}
        back={{ href: `/textbooks?area=${area}`, label: "교재관리" }}
      />
      {can(role, "papers") ? (
        <NewTextbook
          key={area}
          area={area}
          templates={templates.filter((item) => item.area === area)}
        />
      ) : (
        <ViewOnly permission="papers" what="교재는" />
      )}
    </div>
  );
}
