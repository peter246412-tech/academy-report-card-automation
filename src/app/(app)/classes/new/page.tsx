import type { Metadata } from "next";
import { TermLink } from "@/components/app/term-link";
import { CLASS_KIND_LABELS } from "@/lib/config/school";
import { getClassFormOptions } from "@/lib/data/school";
import { ClassForm } from "../class-form";

export const metadata: Metadata = { title: "반 만들기" };

export default async function NewClassPage({ searchParams }: PageProps<"/classes/new">) {
  const kind = (await searchParams).kind === "grammar" ? "grammar" : "regular";
  const options = await getClassFormOptions();
  return (
    <div className="max-w-3xl">
      <TermLink href="/classes" className="text-sm">
        반관리
      </TermLink>
      <h1 className="mt-1 mb-4 text-xl font-semibold">{CLASS_KIND_LABELS[kind]} 만들기</h1>
      <ClassForm kind={kind} options={options} />
    </div>
  );
}
