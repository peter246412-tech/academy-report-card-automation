import { NextResponse } from "next/server";
import { getRole } from "@/lib/auth/viewer";
import { getTextbookFile } from "@/lib/data/textbooks";
import { createViewUrl } from "@/lib/storage";

/** 원본 PDF를 연다. 주소는 누를 때마다 새로 만들고 1분 뒤에 닫힌다. */
export async function GET(request: Request, { params }: RouteContext<"/textbooks/[id]/file">) {
  await getRole();
  const path = await getTextbookFile((await params).id);
  if (!path) return new NextResponse("원본 파일이 없습니다.", { status: 404 });
  return NextResponse.redirect(new URL(await createViewUrl(path), request.url));
}
