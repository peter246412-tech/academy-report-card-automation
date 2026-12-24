import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-layout";
import { Steps } from "@/components/app/steps";
import { TermLink } from "@/components/app/term-link";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listOutputImages } from "@/lib/data/settings";
import { getWritingTest, listSentences, listWritingClasses } from "@/lib/data/writing";
import { cn } from "@/lib/utils";
import { reviewTest } from "@/lib/writing/sheets";
import { PAPER_STEPS } from "../../../steps";
import { loadTest } from "../../load";
import { SheetPicker } from "./sheet-picker";
import { SheetPrint } from "./sheet-print";

type Props = PageProps<"/exam-papers/writing/[testId]/print">;

const SHEETS = { test: "시험지", key: "채점지" } as const;
const text = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
const sheetOf = (value: string | string[] | undefined) => (value === "key" ? "key" : "test");

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ testId }, { sheet }] = await Promise.all([params, searchParams]);
  const test = await getWritingTest(testId);
  return { title: { absolute: `${test?.title ?? "Writing"} ${SHEETS[sheetOf(sheet)]}` } };
}

export default async function WritingPrintPage({ params, searchParams }: Props) {
  const [{ testId }, query] = await Promise.all([params, searchParams]);
  const path = `/exam-papers/writing/${testId}`;
  const sheet = sheetOf(query.sheet);
  const { test, locked } = await loadTest(testId, query.term, `${path}/print`);
  const [role, classes, bank, images] = await Promise.all([
    getRole(),
    listWritingClasses(test.id),
    listSentences(),
    listOutputImages(),
  ]);
  const { ready, blocked, changed } = reviewTest(classes, bank);
  const who = text(query.who);
  const students = who
    ? ready.filter((student) => student.id === who || student.classId === who)
    : ready;
  // 일부만 골랐으면 전체 파일과 헷갈리지 않게 이름을 붙인다.
  const chosen =
    students.length < ready.length &&
    (students.find((student) => student.id === who)?.name ?? students[0]?.className);

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={`${SHEETS[sheet]} 미리보기`}
          description={test.title}
          back={{ href: path, label: "출제 확인하기" }}
        />
        <Steps steps={PAPER_STEPS} current={4} />
        <div className="mb-7 flex flex-wrap items-end gap-x-7 gap-y-4">
          <nav aria-label="종류" className="flex gap-2">
            {(["test", "key"] as const).map((value) => (
              <TermLink
                key={value}
                plain
                replace
                href={`${path}/print?sheet=${value}${who && `&who=${who}`}`}
                aria-current={value === sheet ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center rounded-full border px-4 text-sm transition-colors md:h-10",
                  value === sheet
                    ? "border-gold bg-notice font-semibold"
                    : "bg-card text-secondary-foreground hover:border-gold",
                )}
              >
                {SHEETS[value]}
              </TermLink>
            ))}
          </nav>
          <SheetPicker
            value={students.length < ready.length ? who : ""}
            classes={classes
              .map((item) => ({
                id: item.id,
                name: item.class_name,
                students: ready
                  .filter((student) => student.classId === item.id)
                  .map(({ id, name }) => ({ id, name })),
              }))
              .filter((item) => item.students.length > 0)}
          />
        </div>
      </div>
      <SheetPrint
        key={sheet}
        sheet={sheet}
        fileName={[`${test.title} ${SHEETS[sheet]}`, chosen].filter(Boolean).join(" ")}
        // 시험지 화면에는 영어 정답을 아예 보내지 않는다.
        students={students.map(({ questions, ...student }) => ({
          ...student,
          lines: questions.map((question) =>
            sheet === "test" ? question.korean : question.english,
          ),
        }))}
        blocked={blocked}
        changed={changed}
        logo={images.logo}
        editable={!locked && can(role, "papers")}
      />
    </>
  );
}
