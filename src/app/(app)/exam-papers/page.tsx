import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { Steps } from "@/components/app/steps";
import { TermLink } from "@/components/app/term-link";
import { PAPER_STEPS } from "./steps";

export const metadata: Metadata = { title: "시험지 만들기" };

export default function ExamPapersPage() {
  return (
    <>
      <PageHeader title="시험지 만들기" description="어떤 시험지를 만들지 골라 주세요." />
      <Steps steps={PAPER_STEPS} current={1} />
      <ul className="grid gap-4 md:grid-cols-3">
        <li>
          <TermLink
            plain
            href="/exam-papers/writing"
            className="flex h-full min-h-36 flex-col justify-between gap-4 rounded-xl border bg-card p-6 transition-colors hover:border-gold"
          >
            <span className="font-heading text-2xl font-semibold">Writing</span>
            <span>Alpha 문장 은행에서 학생마다 25문항을 뽑습니다.</span>
          </TermLink>
        </li>
        {["Reading", "Grammar"].map((name) => (
          <li
            key={name}
            className="flex min-h-36 flex-col justify-between gap-4 rounded-xl border border-dashed p-6 text-secondary-foreground"
          >
            <span className="font-heading text-2xl font-semibold">{name}</span>
            <span>아직 만들 수 없습니다. 다음 단계에서 준비합니다.</span>
          </li>
        ))}
      </ul>
    </>
  );
}
