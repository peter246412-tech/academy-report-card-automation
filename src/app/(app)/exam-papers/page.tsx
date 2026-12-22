import type { Metadata } from "next";
import { UpcomingPage } from "@/components/app/upcoming-page";

export const metadata: Metadata = { title: "시험지 만들기" };

export default function ExamPapersPage() {
  return (
    <UpcomingPage
      title="시험지 만들기"
      features={["교재 범위와 난이도 선택", "시험지 편집과 저장", "시험지 보관함"]}
    />
  );
}
