import type { Metadata } from "next";
import { UpcomingPage } from "@/components/app/upcoming-page";

export const metadata: Metadata = { title: "학생관리" };

export default function StudentsPage() {
  return (
    <UpcomingPage
      title="학생관리"
      features={["학생 검색과 등록", "정규반·Grammar반 배정과 이동", "휴원, 퇴원, 복귀", "명단 붙여넣기"]}
    />
  );
}
