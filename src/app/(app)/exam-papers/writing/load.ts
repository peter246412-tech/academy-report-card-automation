import "server-only";
import { notFound, redirect } from "next/navigation";
import { listClasses, listStudents } from "@/lib/data/school";
import { listTerms } from "@/lib/data/terms";
import { getWritingTest, listSentences } from "@/lib/data/writing";
import { resolveTerm } from "@/lib/terms";
import { sortUnits } from "@/lib/writing/units";

/** 주소의 시험지를 찾는다. 위쪽 분기 표시가 시험지의 분기와 어긋나지 않게 맞춘다. */
export async function loadTest(
  testId: string,
  requestedTerm: string | string[] | undefined,
  path: string,
) {
  const [test, terms] = await Promise.all([getWritingTest(testId), listTerms()]);
  const term = terms.find((candidate) => candidate.id === test?.term_id);
  if (!test || !term) notFound();
  const shown = resolveTerm(terms, typeof requestedTerm === "string" ? requestedTerm : null);
  if (shown?.id !== term.id) redirect(`${path}?term=${term.id}`);
  return { test, term, locked: term.status === "locked" };
}

/** 학생과 범위를 넣는 화면에 필요한 명단과 단원. 화면에 필요한 값만 넘긴다. */
export async function loadRoster() {
  const [classes, students, sentences] = await Promise.all([
    listClasses(),
    listStudents(),
    listSentences(),
  ]);
  return {
    classes: classes
      .filter((item) => item.kind === "regular" && item.is_active)
      .map(({ id, name }) => ({ id, name })),
    students: students
      .filter((student) => student.status !== "withdrawn")
      .map(({ id, name, status, regular_class_id, regular_class_name }) => ({
        id,
        name,
        status,
        regular_class_id,
        regular_class_name,
      })),
    units: sortUnits(sentences.map((item) => item.unit)),
  };
}
