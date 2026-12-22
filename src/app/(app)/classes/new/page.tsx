import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/app/page-layout";
import { getClassFormOptions } from "@/lib/data/school";
import { ClassForm } from "../class-form";

export const metadata: Metadata = { title: "반 추가" };

export default async function NewClassPage() {
  const options = await getClassFormOptions();
  return (
    <div className="max-w-3xl">
      <PageHeader title="반 추가" back={{ href: "/classes", label: "반 · 선생님 관리" }} />
      <Card>
        <ClassForm options={options} />
      </Card>
    </div>
  );
}
