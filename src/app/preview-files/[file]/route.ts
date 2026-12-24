import { previewFiles } from "@/lib/storage";
import { isPreview } from "@/lib/supabase/env";

// 연결 전 미리보기에서 Supabase Storage를 대신한다. 운영 빌드에서는 항상 404다.

export async function PUT(request: Request, { params }: RouteContext<"/preview-files/[file]">) {
  if (!isPreview) return new Response(null, { status: 404 });
  previewFiles.set((await params).file, await request.arrayBuffer());
  return new Response(null);
}

export async function GET(_: Request, { params }: RouteContext<"/preview-files/[file]">) {
  const file = isPreview && previewFiles.get((await params).file);
  if (!file) return new Response(null, { status: 404 });
  return new Response(file, { headers: { "Content-Type": "application/pdf" } });
}
