"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, SaveMessage, useSave } from "@/components/app/form";
import { Card } from "@/components/app/page-layout";
import { useReader } from "@/components/app/use-reader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { TemplateOption } from "@/lib/data/textbooks";
import { hasBody, type Area } from "@/lib/textbooks/areas";
import type { BodyPage } from "@/lib/textbooks/body";
import { matchTemplate, nameFromFile } from "@/lib/textbooks/name";
import { uploadOriginal } from "@/lib/upload";
import { createTextbook } from "../actions";
import { BookFileField } from "../file-field";
import { TemplateOptions } from "../template-options";

/** 파일을 고르면 이름과 양식을 짐작해 채우고, 읽은 결과를 확인한 뒤 등록한다. */
export function NewTextbook({ area, templates }: { area: Area; templates: TemplateOption[] }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  // 직접 고르기 전에는 이름에 맞는 양식을 따라간다.
  const [chosen, setChosen] = useState<string | null>(null);
  const reader = useReader<BodyPage[]>();
  const { pending, error, save } = useSave();
  const guess = matchTemplate(name, templates) ?? (area === "grammar" ? templates[0] : undefined);
  const templateId = chosen ?? guess?.id ?? "";

  async function create() {
    const uploaded = await uploadOriginal(file);
    if (!uploaded.ok) return uploaded;
    return createTextbook({
      area,
      name,
      templateId,
      pages: reader.result,
      file: uploaded.data,
    });
  }

  return (
    <Card>
      <form
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          save(create, (id) => router.push(`/textbooks/${id}`));
        }}
      >
        {hasBody(area) && (
          <BookFileField
            label="교재 파일 (없으면 비워 두세요)"
            reader={reader}
            file={file}
            disabled={pending}
            onFile={(next) => {
              setFile(next);
              if (next && !name.trim()) setName(nameFromFile(next.name));
            }}
          />
        )}
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="교재 이름" hint="반 기본 교재와 성적표에 이 이름이 나옵니다.">
            {(id) => (
              <Input
                id={id}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                required
                autoComplete="off"
              />
            )}
          </Field>
          {hasBody(area) && (
            <Field label="기본 시험 양식" hint="시험지를 만들 때 처음에 골라져 있는 양식입니다.">
              {(id) => (
                <NativeSelect
                  id={id}
                  value={templateId}
                  onChange={(event) => setChosen(event.target.value)}
                  className="w-full"
                >
                  <TemplateOptions templates={templates} />
                </NativeSelect>
              )}
            </Field>
          )}
        </div>
        <SaveMessage error={error} />
        <Button
          type="submit"
          size="lg"
          disabled={pending || (file !== null && !reader.result)}
          className="w-fit"
        >
          {pending ? "저장 중" : "교재 추가하기"}
        </Button>
      </form>
    </Card>
  );
}
