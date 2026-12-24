import { NextResponse } from "next/server";
import { getRole } from "@/lib/auth/viewer";
import { getExamPaper } from "@/lib/data/exam-papers";
import { createViewUrl } from "@/lib/storage";

/** 올린 원본 PDF. 주소는 열 때마다 새로 만들고 1분 뒤에 닫힌다. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/exam-papers/library/[id]/file">,
) {
  await getRole();
  const paper = await getExamPaper((await params).id);
  if (!paper) return new NextResponse("시험지가 없습니다.", { status: 404 });
  return NextResponse.redirect(new URL(await createViewUrl(paper.file_path), request.url));
}
