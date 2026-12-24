"use client";

import { useRef, type ChangeEvent } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { SaveMessage, useSave } from "@/components/app/form";
import { Card, Section } from "@/components/app/page-layout";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";
import { MAX_IMAGE_BYTES, OUTPUT_IMAGES, type OutputImageId } from "@/lib/config/output";
import { saveOutputImage } from "./actions";

export function OutputImages({
  images,
  canEdit,
}: {
  images: Partial<Record<OutputImageId, string>>;
  canEdit: boolean;
}) {
  return (
    <Section title="로고와 직인" aside="PNG 또는 JPG, 500KB 이하">
      <div className="grid gap-4 sm:grid-cols-2">
        {(Object.keys(OUTPUT_IMAGES) as OutputImageId[]).map((id) => (
          <ImageCard key={id} id={id} dataUrl={images[id]} canEdit={canEdit} />
        ))}
      </div>
    </Section>
  );
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function ImageCard({
  id,
  dataUrl,
  canEdit,
}: {
  id: OutputImageId;
  dataUrl?: string;
  canEdit: boolean;
}) {
  const label = OUTPUT_IMAGES[id];
  const input = useRef<HTMLInputElement>(null);
  const { pending, error, notice, save } = useSave();

  async function upload(file: File): Promise<ActionResult> {
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      return { ok: false, message: "PNG나 JPG 이미지를 골라 주세요." };
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return { ok: false, message: "500KB 이하 이미지를 골라 주세요." };
    }
    return saveOutputImage({ id, dataUrl: await readDataUrl(file) });
  }

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // 같은 파일을 다시 골라도 change가 일어나게 비운다.
    event.target.value = "";
    if (file)
      save(
        () => upload(file),
        () => "저장했습니다.",
      );
  }

  return (
    <Card className="flex flex-col gap-4">
      <h3 className="text-sm font-medium">{label}</h3>
      <div className="flex h-28 items-center justify-center rounded-lg border border-dashed p-3">
        {dataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- DB에 저장한 data URL이라 최적화할 원본 주소가 없다.
          <img
            src={dataUrl}
            alt={`등록한 ${label}`}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <span className="text-sm">등록한 이미지가 없습니다.</span>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg"
        aria-label={`${label} 파일`}
        onChange={onChange}
        className="hidden"
      />
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => input.current?.click()}
          >
            {pending ? "저장 중" : dataUrl ? `${label} 바꾸기` : `${label} 올리기`}
          </Button>
          {dataUrl && (
            <ConfirmDialog
              trigger={
                <Button type="button" variant="outline" disabled={pending}>
                  {label} 지우기
                </Button>
              }
              title={`${label} 이미지를 지울까요?`}
              confirmLabel="지우기"
              onConfirm={() => saveOutputImage({ id, dataUrl: null })}
            >
              지우면 되돌릴 수 없습니다. 다시 쓰려면 이미지 파일을 새로 올려야 합니다.
            </ConfirmDialog>
          )}
        </div>
      )}
      <SaveMessage error={error} notice={notice} />
    </Card>
  );
}
