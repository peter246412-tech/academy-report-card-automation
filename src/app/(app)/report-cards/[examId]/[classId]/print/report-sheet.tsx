/* eslint-disable @next/next/no-img-element -- 인쇄할 때 바로 준비되어 있어야 하고, DB의 data URL도 쓴다. */
import { Fragment } from "react";
import type { OutputImageId, OutputSettings } from "@/lib/config/output";
import type { LabeledValue, Report } from "@/lib/report-output";

const AXIS = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 0];

export type SheetFrame = {
  title: string;
  commentTitle: string;
  school: Pick<OutputSettings, "schoolName" | "phone" | "address">;
  images: Partial<Record<OutputImageId, string>>;
};

/** 성적표 한 장. */
export function ReportSheet({ report, frame }: { report: Report; frame: SheetFrame }) {
  const { attitude, textbooks, chart, comments } = report;
  const { school, images } = frame;
  const hasTables = attitude.length > 0 || textbooks.length > 0;
  return (
    <div className="report">
      <div className="report-body" data-report-body>
        <img className="report-logo" src={images.logo ?? "/report-logo.png"} alt="World Prep" />
        <div className="report-title">{frame.title}</div>
        <div className="report-student">
          <span>Name: {report.studentName}</span>
          {report.grade && <span>Grade: {report.grade}</span>}
          <span>Class: {report.className}</span>
        </div>

        <div className="report-summary">
          {hasTables && (
            <div className="report-tables">
              {attitude.length > 0 && (
                <table>
                  <thead className="report-head">
                    <tr>
                      <th>Attitude</th>
                      <th>Need Improvement/Good/Perfect</th>
                    </tr>
                  </thead>
                  <Rows rows={attitude} />
                </table>
              )}
              {textbooks.length > 0 && (
                <table>
                  <thead>
                    <tr>
                      <td colSpan={2} className="report-books">
                        TEXTBOOK
                      </td>
                    </tr>
                  </thead>
                  <Rows rows={textbooks} />
                </table>
              )}
            </div>
          )}
          {chart.length > 0 && <Chart chart={chart} />}
        </div>

        {comments.length > 0 && (
          <>
            <div className="report-heading">
              <svg width="17" height="17" viewBox="0 0 17 17" aria-hidden>
                <path d="M.5 0v16.5H17" fill="none" stroke="#bbb" />
                <path d="M3 10h3v6H3z" fill="#6aa84f" />
                <path d="M7 6h3v10H7z" fill="#3c78d8" />
                <path d="M11 3h3v13h-3z" fill="#cc0000" />
              </svg>
              {frame.commentTitle}
            </div>
            <table className="report-comments">
              <thead>
                <tr>
                  <th>Skill</th>
                  <th>Teacher’s Comments</th>
                </tr>
              </thead>
              <Rows rows={comments} />
            </table>
          </>
        )}
      </div>

      <div className="report-school">
        <b>{school.schoolName}</b>
        {images.seal && <img src={images.seal} alt="직인" />}
        {school.phone && <span>{school.phone}</span>}
        {school.address && <span>{school.address}</span>}
      </div>
    </div>
  );
}

function Rows({ rows }: { rows: LabeledValue[] }) {
  return (
    <tbody>
      {rows.map((row) => (
        <tr key={row.label}>
          <th scope="row">
            {/* 좁은 칸에서는 가운뎃점 뒤에서 줄을 바꾼다. */}
            {row.label.split("·").map((part, index) => (
              <Fragment key={part}>
                {index > 0 && (
                  <>
                    ·<wbr />
                  </>
                )}
                {part}
              </Fragment>
            ))}
          </th>
          <td>{row.value}</td>
        </tr>
      ))}
    </tbody>
  );
}

function Chart({ chart }: { chart: Report["chart"] }) {
  const hasAverage = chart.some((item) => item.average !== null);
  // 0점도 막대가 있었다는 것은 보이게 1%만큼 그린다.
  const height = (value: number) => ({ height: `${Math.max(1, value)}%` });
  return (
    <div className={chart.length <= 2 ? "report-chart report-wide" : "report-chart"}>
      <div className="report-chart-head">
        Achievement Rate
        <span className="report-legend">
          {hasAverage && (
            <span>
              평균:
              <i className="report-average" />
            </span>
          )}
          <span>
            학생점수:
            <i className="report-score" />
          </span>
        </span>
      </div>
      <div className="report-plot">
        {AXIS.map((value) => (
          <span key={value} className="report-axis" style={{ bottom: `${value}%` }}>
            {value}
          </span>
        ))}
        {chart.map((item) => (
          <div key={item.label} className="report-bars">
            {item.average !== null && <i className="report-average" style={height(item.average)} />}
            <i className="report-score" style={height(item.score)} />
          </div>
        ))}
      </div>
      <div className="report-labels">
        {chart.map((item) => (
          <span key={item.label}>{item.label}</span>
        ))}
      </div>
    </div>
  );
}
