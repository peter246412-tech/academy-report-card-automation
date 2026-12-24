"use client";

import { Field } from "@/components/app/form";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { Area } from "@/lib/textbooks/areas";
import {
  NAME_FIELDS,
  unitWord,
  type NameFields,
  type PaperRange,
  type RangeKind,
} from "@/lib/textbooks/papers";
import type { PaperInput } from "./actions";

/** 저장된 범위를 입력칸의 글로 바꾼다. */
export const rangeInput = ({ range_kind, range_from, range_to }: PaperRange) => ({
  rangeKind: range_kind,
  from: String(range_from ?? ""),
  to: String(range_to ?? ""),
});

/** 시험지의 범위와 이름, 머리글 모양. 올릴 때와 고칠 때 함께 쓴다. */
export function PaperFields({
  area,
  value,
  onChange,
  showShrink,
}: {
  area: Area;
  value: PaperInput;
  onChange: (value: PaperInput) => void;
  showShrink: boolean;
}) {
  const change = (next: Partial<PaperInput>) => onChange({ ...value, ...next });
  const word = unitWord(area);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-5">
        <Field label="범위">
          {(id) => (
            <NativeSelect
              id={id}
              value={value.rangeKind}
              onChange={(event) => change({ rangeKind: event.target.value as RangeKind })}
              className="w-36"
            >
              <option value="unit">{word}</option>
              <option value="page">쪽수</option>
              <option value="all">책 전체</option>
            </NativeSelect>
          )}
        </Field>
        {value.rangeKind !== "all" &&
          (["from", "to"] as const).map((key) => (
            <Field key={key} label={key === "from" ? "처음" : "끝 (하나면 비움)"}>
              {(id) => (
                <Input
                  id={id}
                  value={value[key]}
                  onChange={(event) => change({ [key]: event.target.value })}
                  inputMode="numeric"
                  maxLength={3}
                  required={key === "from"}
                  autoComplete="off"
                  className="w-32"
                />
              )}
            </Field>
          ))}
      </div>
      <Field label="이름 (없으면 비워 두세요)" hint="예: Midterm, 단원평가">
        {(id) => (
          <Input
            id={id}
            value={value.name}
            onChange={(event) => change({ name: event.target.value })}
            maxLength={100}
            autoComplete="off"
            className="max-w-md"
          />
        )}
      </Field>
      <Field label="이름 · 날짜 · 점수 칸">
        {(id) => (
          <NativeSelect
            id={id}
            value={value.nameFields}
            onChange={(event) => change({ nameFields: event.target.value as NameFields })}
            className="w-44"
          >
            {Object.entries(NAME_FIELDS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      {showShrink && (
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={value.shrink}
            onChange={(event) => change({ shrink: event.target.checked })}
            className="size-5 shrink-0 accent-primary"
          />
          시험지를 조금 줄여서 머리글 자리 만들기
        </label>
      )}
    </div>
  );
}
