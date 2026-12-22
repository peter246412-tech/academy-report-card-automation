import type { Metadata } from "next";
import { UpcomingPage } from "@/components/app/upcoming-page";

export const metadata: Metadata = { title: "반관리" };

export default function ClassesPage() {
  return (
    <UpcomingPage
      title="반관리"
      features={["정규반과 Grammar반 목록", "반 만들기, 수정, 폐강", "반별 학생과 배정 이력"]}
    />
  );
}
