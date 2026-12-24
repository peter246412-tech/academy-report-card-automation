import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page-layout";
import { Steps } from "@/components/app/steps";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listWritingClasses } from "@/lib/data/writing";
import { withTerm } from "@/lib/terms";
import { PAPER_STEPS } from "../../../steps";
import { DraftForm } from "../../draft-form";
import { loadRoster, loadTest } from "../../load";

export const metadata: Metadata = { title: "시험지에 학생 추가" };

export default async function AddStudentsPage({
  params,
  searchParams,
}: PageProps<"/exam-papers/writing/[testId]/add">) {
  const { testId } = await params;
  const path = `/exam-papers/writing/${testId}`;
  const { test, term, locked } = await loadTest(testId, (await searchParams).term, `${path}/add`);
  if (locked || !can(await getRole(), "papers")) redirect(withTerm(path, term.id));
  const [roster, classes] = await Promise.all([loadRoster(), listWritingClasses(test.id)]);
  return (
    <>
      <PageHeader
        title={`${test.title}에 학생 추가`}
        description="이미 있는 학생의 문제는 바뀌지 않습니다. 새 학생만 출제합니다."
        back={{ href: path, label: test.title }}
      />
      <Steps steps={PAPER_STEPS} current={2} />
      <DraftForm
        termId={term.id}
        test={{
          id: test.id,
          title: test.title,
          studentIds: classes.flatMap((item) =>
            item.students.flatMap((student) => student.student_id ?? []),
          ),
        }}
        {...roster}
      />
    </>
  );
}
