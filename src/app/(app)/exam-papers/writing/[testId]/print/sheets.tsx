/* eslint-disable @next/next/no-img-element -- 인쇄할 때 바로 준비되어 있어야 하고, DB의 data URL도 쓴다. */
import { Fragment } from "react";
import { Paper } from "@/components/print/paper";
import { pairs } from "@/lib/writing/sheets";
import type { PrintStudent } from "./sheet-print";

/** 시험지 한 쪽에 들어가는 문항 수. 예시 시험지의 줄 간격으로 셈한 값이다. */
const PAGES = [
  { from: 0, to: 8 },
  { from: 8, to: 20 },
  { from: 20, to: 25 },
];

/** 학생마다 새 쪽에서 시작한다. 한국어 문제만 받는다. */
export function TestSheets({
  students,
  skipped,
  logo,
  onReplace,
  pending,
}: {
  students: PrintStudent[];
  skipped: string[];
  logo?: string;
  onReplace?: (student: PrintStudent, index: number) => void;
  pending: boolean;
}) {
  return students.map((student) => (
    <Fragment key={student.id}>
      {PAGES.map(({ from, to }, page) => (
        <Paper
          key={page}
          id={`${student.id}|${page}`}
          size="A4"
          label={`${student.name} 시험지 ${page + 1}쪽`}
          skip={skipped.includes(student.id)}
        >
          <div className="exam-page">
            {page === 0 && (
              <img
                className="exam-logo exam-logo-top"
                src={logo ?? "/report-logo.png"}
                alt="World Prep"
              />
            )}
            <div className="exam-area" data-area={student.id}>
              {page === 0 && (
                <>
                  <div className="exam-title">Alpha Essay Writing Test</div>
                  <table className="exam-info">
                    <thead>
                      <tr>
                        <th>시험 범위</th>
                        <th>이름</th>
                        <th>점수</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{student.range}</td>
                        <td>{student.name}</td>
                        <td />
                      </tr>
                    </tbody>
                  </table>
                  <div className="exam-guide">
                    다음 한글 문장을 영어로 바르게 번역하세요. (총 20~25문항)
                  </div>
                </>
              )}
              {student.lines.slice(from, to).map((line, index) => {
                const at = from + index;
                return (
                  <div key={at} className="exam-item">
                    <div className="exam-question" data-question={`${student.id}|${at + 1}`}>
                      <span className="exam-number">{at + 1}.</span>
                      {line}
                    </div>
                    <div className="exam-answer" />
                    {onReplace && (
                      <button
                        type="button"
                        className="exam-replace"
                        data-screen-only
                        disabled={pending}
                        aria-label={`${student.name} ${at + 1}번 문항 바꾸기`}
                        onClick={() => onReplace(student, at)}
                      >
                        바꾸기
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <img className="exam-logo" src={logo ?? "/report-logo.png"} alt="" />
          </div>
        </Paper>
      ))}
    </Fragment>
  ));
}

/** A4 한 장에 두 명씩, 영어 정답만. 자리를 넘치는 학생은 빼고 짝을 짓는다. */
export function AnswerSheets({
  students,
  skipped,
}: {
  students: PrintStudent[];
  skipped: string[];
}) {
  const printed = pairs(students.filter((student) => !skipped.includes(student.id)));
  const left = pairs(students.filter((student) => skipped.includes(student.id)));
  return [...printed, ...left].map((pair, page) => (
    <Paper
      key={pair[0].id}
      id={`key|${pair[0].id}`}
      size="A4"
      label={`채점지 ${page + 1}쪽`}
      skip={page >= printed.length}
    >
      <div className="key-page">
        {pair.map((student) => (
          <div key={student.id} className="key-student" data-area={student.id}>
            <div className="key-name">{student.name}</div>
            <div className="key-about">
              {student.className}&nbsp; |&nbsp; {student.range}
            </div>
            {student.lines.map((line, index) => (
              <div key={index} className="key-answer">
                <span className="key-number">{index + 1}.</span>
                {line}
              </div>
            ))}
          </div>
        ))}
        <div className="key-footer">{page + 1}</div>
      </div>
    </Paper>
  ));
}
