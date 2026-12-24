import type { Metadata } from "next";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { DataTable, Td, Th } from "@/components/app/data-table";
import { MoreActions } from "@/components/app/more-actions";
import { PageHeader, Section } from "@/components/app/page-layout";
import { Steps } from "@/components/app/steps";
import { TermLink } from "@/components/app/term-link";
import { ViewOnly } from "@/components/app/view-only";
import { Button, buttonVariants } from "@/components/ui/button";
import { getRole } from "@/lib/auth/viewer";
import { can } from "@/lib/config/staff";
import { listSentences, listWritingClasses } from "@/lib/data/writing";
import { termLabel } from "@/lib/terms";
import { cn } from "@/lib/utils";
import { reviewTest } from "@/lib/writing/sheets";
import { rangeLabel } from "@/lib/writing/units";
import { PAPER_STEPS } from "../../steps";
import { applySentenceEdits, redrawTest } from "../actions";
import { loadTest } from "../load";
import { DeleteTest } from "./delete-test";
import { RunButton } from "./run-button";
import { StudentDialog } from "./student-dialog";

export const metadata: Metadata = { title: "Writing 시험지" };

export default async function WritingTestPage({
  params,
  searchParams,
}: PageProps<"/exam-papers/writing/[testId]">) {
  const { testId } = await params;
  const path = `/exam-papers/writing/${testId}`;
  const { test, term, locked } = await loadTest(testId, (await searchParams).term, path);
  const [role, classes, bank] = await Promise.all([
    getRole(),
    listWritingClasses(test.id),
    listSentences(),
  ]);
  const editable = !locked && can(role, "papers");
  const { ready, blocked, changed } = reviewTest(classes, bank);
  const reasons = new Map(blocked.map((item) => [item.id, item.reason]));
  const clean = blocked.length + changed.length === 0;

  return (
    <>
      <PageHeader
        title={test.title}
        description={`${termLabel(term)} Writing 시험지 · ${test.class_count}개 반 ${test.student_count}명`}
        back={{ href: "/exam-papers/writing", label: "Writing 시험지" }}
        actions={
          <>
            {editable && (
              <MoreActions>
                <TermLink
                  plain
                  href={`${path}/add`}
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  학생 추가
                </TermLink>
                <ConfirmDialog
                  trigger={
                    <Button variant="outline" size="lg">
                      모두 다시 출제
                    </Button>
                  }
                  title="모든 학생을 다시 출제할까요?"
                  confirmLabel="다시 출제하기"
                  onConfirm={async () => {
                    "use server";
                    const result = await redrawTest(testId, "all");
                    return result.ok ? { ok: true, data: undefined } : result;
                  }}
                >
                  모든 학생의 문제가 새로 바뀝니다. 이미 인쇄한 시험지와 채점지는 맞지 않게 됩니다.
                </ConfirmDialog>
                <DeleteTest
                  id={test.id}
                  title={test.title}
                  termId={term.id}
                  students={test.student_count}
                />
              </MoreActions>
            )}
            <TermLink
              plain
              href={`${path}/print?sheet=key`}
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              채점지 미리보기
            </TermLink>
            <TermLink
              plain
              href={`${path}/print?sheet=test`}
              className={buttonVariants({ size: "lg" })}
            >
              시험지 미리보기
            </TermLink>
          </>
        }
      />
      <Steps steps={PAPER_STEPS} current={2} />
      {!can(role, "papers") && <ViewOnly permission="papers" what="시험지는" />}

      <div className="flex flex-col gap-9">
        <Section title="출제 점검">
          <div
            role="status"
            className={cn(
              "rounded-xl border px-5 py-4",
              clean ? "bg-success" : "border-notice-border bg-notice",
            )}
          >
            {clean ? (
              <p className="font-medium text-success-foreground">
                {ready.length}명 모두 25문항이고, 단원별 문항 수·중복·원문을 확인했습니다.
              </p>
            ) : (
              <dl className="flex flex-col gap-4">
                {blocked.length > 0 && (
                  <div>
                    <dt className="font-semibold">인쇄에서 빠지는 학생 {blocked.length}명</dt>
                    {blocked.map((item) => (
                      <dd key={item.id} className="mt-1 text-sm">
                        <b className="font-semibold">
                          {item.className} {item.name}
                        </b>{" "}
                        {item.reason}
                      </dd>
                    ))}
                    <dd className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                      {editable && (
                        <RunButton
                          label="못 한 학생 출제하기"
                          run={redrawTest.bind(null, test.id, "undrawn")}
                        />
                      )}
                      <TermLink
                        href="/exam-papers/writing/sentences?unit=excluded"
                        className="inline-flex min-h-10 items-center"
                      >
                        출제 제외한 문장 보기
                      </TermLink>
                    </dd>
                  </div>
                )}
                {changed.length > 0 && (
                  <div>
                    <dt className="font-semibold">
                      출제한 뒤 문장 은행에서 고친 문장이 있는 학생 {changed.length}명
                    </dt>
                    <dd className="mt-1 text-sm">
                      {changed.map((item) => `${item.name}(${item.numbers})`).join(", ")}. 지금은
                      출제할 때의 문장으로 인쇄됩니다.
                    </dd>
                    {editable && (
                      <dd className="mt-3">
                        <RunButton
                          label="고친 문장 반영하기"
                          run={applySentenceEdits.bind(null, test.id)}
                        />
                      </dd>
                    )}
                  </div>
                )}
              </dl>
            )}
          </div>
        </Section>

        {classes.map((item) => (
          <Section key={item.id} title={item.class_name} aside={`${item.students.length}명`}>
            <DataTable>
              <thead>
                <tr>
                  <Th className="w-1/4">이름</Th>
                  <Th className="w-1/4">범위</Th>
                  <Th>출제</Th>
                  <Th>
                    <span className="sr-only">할 일</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {item.students.map((student) => (
                  <tr key={student.id}>
                    <Td className="text-base font-semibold">{student.student_name}</Td>
                    <Td className="tabular-nums">{rangeLabel(student.units)}</Td>
                    <Td>
                      {reasons.has(student.id) ? (
                        <span className="rounded-sm bg-notice px-1.5 py-0.5 font-medium text-notice-foreground">
                          출제 못 함
                        </span>
                      ) : (
                        "25문항"
                      )}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-2">
                        {!reasons.has(student.id) && (
                          <TermLink
                            plain
                            href={`${path}/print?sheet=test&who=${student.id}`}
                            aria-label={`${student.student_name} 문항 보기`}
                            className={buttonVariants({ variant: "outline" })}
                          >
                            문항 보기
                          </TermLink>
                        )}
                        {editable && (
                          <StudentDialog
                            key={student.updated_at}
                            id={student.id}
                            name={student.student_name}
                            range={rangeLabel(student.units).slice(1)}
                            updatedAt={student.updated_at}
                          />
                        )}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            {item.reading_range && (
              <p className="mt-2 text-sm whitespace-pre-line">
                <b className="font-medium">따로 저장한 리딩·리스닝 범위</b>
                {"\n"}
                {item.reading_range}
              </p>
            )}
          </Section>
        ))}
      </div>
    </>
  );
}
