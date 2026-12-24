import "server-only";
import { notFound, redirect } from "next/navigation";
import { getExam } from "@/lib/data/reports";
import { getClass } from "@/lib/data/school";
import { listTerms } from "@/lib/data/terms";
import { followsStudents, resolveTerm } from "@/lib/terms";

/** 주소의 성적표와 반을 찾는다. 위쪽 분기 표시가 성적표의 분기와 어긋나지 않게 맞춘다. */
export async function loadExamClass(
  { examId, classId }: { examId: string; classId: string },
  requestedTerm: string | string[] | undefined,
  path: string,
) {
  const [exam, item, terms] = await Promise.all([getExam(examId), getClass(classId), listTerms()]);
  const term = terms.find((candidate) => candidate.id === exam?.term_id);
  if (!exam || !item || !term) notFound();
  const shown = resolveTerm(terms, typeof requestedTerm === "string" ? requestedTerm : null);
  if (shown?.id !== term.id) redirect(`${path}?term=${term.id}`);
  return {
    exam,
    item,
    term,
    locked: term.status === "locked",
    followsStudents: followsStudents(terms, term),
  };
}
