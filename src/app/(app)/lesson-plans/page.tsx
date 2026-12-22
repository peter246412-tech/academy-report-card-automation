import type { Metadata } from "next";
import { UpcomingPage } from "@/components/app/upcoming-page";

export const metadata: Metadata = { title: "학습계획표" };

export default function LessonPlansPage() {
  return (
    <UpcomingPage
      title="학습계획표"
      features={["반별 주차 계획", "지난 분기 계획 복사", "학생별 코멘트와 인쇄"]}
    />
  );
}
