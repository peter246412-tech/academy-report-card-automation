import { redirect } from "next/navigation";
import { withTerm } from "@/lib/terms";

/** 시험지 만들기는 영역 탭으로 나뉜다. 처음에는 Writing을 연다. */
export default async function ExamPapersPage({ searchParams }: PageProps<"/exam-papers">) {
  const { term } = await searchParams;
  redirect(withTerm("/exam-papers/writing", typeof term === "string" ? term : undefined));
}
