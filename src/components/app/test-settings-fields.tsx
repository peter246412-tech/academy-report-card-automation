"use client";

import { useState } from "react";
import { Field } from "@/components/app/form";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  DIFFICULTIES,
  QUESTION_COUNTS,
  QUESTION_LANGUAGES,
  suggestWritten,
  type QuestionCount,
  type TestSettings,
} from "@/lib/test-settings";

/**
 * 시험지를 만들 때 고르는 네 가지. 칸 이름은 questionCount, writtenCount, difficulty, language다.
 * 객관식 개수는 문항 수에서 서술형을 뺀 값이라 적지 않아도 합이 맞는다.
 */
export function TestSettingsFields({ value }: { value: TestSettings }) {
  const [count, setCount] = useState<QuestionCount>(value.questionCount);
  const [written, setWritten] = useState(String(value.writtenCount));
  const choice = count - Number(written);

  return (
    <>
      <Field label="문항 수">
        {(id) => (
          <NativeSelect
            id={id}
            name="questionCount"
            value={count}
            onChange={(event) => {
              const next = Number(event.target.value) as QuestionCount;
              setCount(next);
              setWritten(String(suggestWritten(next)));
            }}
            className="w-full"
          >
            {QUESTION_COUNTS.map((option) => (
              <option key={option} value={option}>
                {option}문항
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field
        label="서술형 개수"
        hint={choice >= 0 ? `객관식 ${choice}개 + 서술형 ${Number(written)}개` : undefined}
      >
        {(id) => (
          <Input
            id={id}
            name="writtenCount"
            type="number"
            min={0}
            max={count}
            step={1}
            required
            value={written}
            onChange={(event) => setWritten(event.target.value)}
            className="tabular-nums"
          />
        )}
      </Field>
      <Field label="난이도">
        {(id) => (
          <NativeSelect
            id={id}
            name="difficulty"
            defaultValue={value.difficulty}
            className="w-full"
          >
            {Object.entries(DIFFICULTIES).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field label="질문 언어">
        {(id) => (
          <NativeSelect id={id} name="language" defaultValue={value.language} className="w-full">
            {Object.entries(QUESTION_LANGUAGES).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
    </>
  );
}
