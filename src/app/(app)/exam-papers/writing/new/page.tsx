import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page-layout";
import { Steps } from "@/components/app/steps";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listTerms } from "@/lib/data/terms";
import { resolveTerm, withTerm } from "@/lib/terms";
import { PAPER_STEPS } from "../../steps";
import { DraftForm } from "../draft-form";
import { loadRoster } from "../load";

export const metadata: Metadata = { title: "새 Writing 시험지" };

export default async function NewWritingTestPage({
  searchParams,
}: PageProps<"/exam-papers/writing/new">) {
  const [{ term: requested }, terms, role, roster] = await Promise.all([
    searchParams,
    listTerms(),
    getRole(),
    loadRoster(),
  ]);
  const term = resolveTerm(terms, typeof requested === "string" ? requested : null);
  if (!term || term.status === "locked" || !can(role, "papers") || roster.units.length === 0) {
    redirect(withTerm("/exam-papers/writing", term?.id));
  }
  return (
    <>
      <PageHeader
        title="새 Writing 시험지"
        back={{ href: "/exam-papers/writing", label: "Writing 시험지" }}
      />
      <Steps steps={PAPER_STEPS} current={2} />
      <DraftForm key={term.id} termId={term.id} {...roster} />
    </>
  );
}
