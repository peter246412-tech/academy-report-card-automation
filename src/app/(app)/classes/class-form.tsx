"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { bookListId } from "@/components/app/book-lists";
import { Field, formValues, SaveButton, SaveMessage, useSave } from "@/components/app/form";
import { Card, Section } from "@/components/app/page-layout";
import { TestSettingsFields } from "@/components/app/test-settings-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { ClassRow } from "@/lib/classes";
import { CLASS_KIND_LABELS, CLASS_KINDS, type ClassKind } from "@/lib/config/school";
import { nameWithRole } from "@/lib/config/staff";
import type { ClassFormOptions } from "@/lib/data/school";
import { withTerm } from "@/lib/terms";
import {
  DEFAULT_TEST_SETTINGS,
  type Difficulty,
  type QuestionLanguage,
} from "@/lib/test-settings";
import { saveClass } from "./actions";

const FORM_ID = "class-form";

export function ClassForm({
  item,
  options,
  canEdit,
}: {
  item?: ClassRow;
  options: ClassFormOptions;
  canEdit: boolean;
}) {
  // 구분은 만들 때만 고른다. 배정 이력이 구분을 기준으로 남기 때문이다.
  const [kind, setKind] = useState<ClassKind>(item?.kind ?? "regular");
  const router = useRouter();
  const term = useSearchParams().get("term");
  const { pending, error, dirty, touch, save } = useSave();

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(
      () =>
        saveClass({
          id: item?.id ?? null,
          kind,
          name: value("name"),
          levelId: value("level"),
          days: value("days"),
          timeSlot: value("timeSlot"),
          teacherId: value("teacher"),
          vocabBook: value("vocabBook"),
          wgBook: value("wgBook"),
          rlBook: value("rlBook"),
          questionCount: value("questionCount"),
          writtenCount: value("writtenCount"),
          difficulty: value("difficulty") as Difficulty,
          language: value("language") as QuestionLanguage,
          updatedAt: item?.updated_at ?? null,
        }),
      (id) => {
        if (!item) router.push(withTerm(`/classes/${id}`, term));
      },
    );
  }

  return (
    <Section
      title="반 정보"
      action={
        !item ? (
          <Button type="submit" form={FORM_ID} disabled={pending}>
            {pending ? "저장 중" : "반 만들기"}
          </Button>
        ) : (
          canEdit && <SaveButton form={FORM_ID} pending={pending} error={error} dirty={dirty} />
        )
      }
    >
      <Card>
        <form
          id={FORM_ID}
          onSubmit={onSubmit}
          onInput={touch}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {!item && (
            <div className="sm:col-span-full sm:w-60">
              <Field label="구분">
                {(id) => (
                  <NativeSelect
                    id={id}
                    value={kind}
                    onChange={(event) => setKind(event.target.value as ClassKind)}
                    className="w-full"
                  >
                    {CLASS_KINDS.map((value) => (
                      <option key={value} value={value}>
                        {CLASS_KIND_LABELS[value]}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
            </div>
          )}
          {/* 저장된 값이 바뀌면 입력칸만 새로 만든다. 저장 상태는 남긴다. */}
          <fieldset key={item?.updated_at} disabled={!canEdit} className="contents">
            <Field label="반 이름">
              {(id) => (
                <Input id={id} name="name" defaultValue={item?.name} autoComplete="off" required />
              )}
            </Field>
            <Field label={kind === "regular" ? "레벨" : "레벨 (선택)"}>
              {(id) => (
                <NativeSelect
                  id={id}
                  name="level"
                  defaultValue={item?.level_id ?? ""}
                  required={kind === "regular"}
                  className="w-full"
                >
                  <option value="">선택</option>
                  {options.levels.map((level) => (
                    <option key={level.id} value={level.id}>
                      {level.name}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="담당">
              {(id) => (
                <NativeSelect
                  id={id}
                  name="teacher"
                  defaultValue={item?.teacher_id ?? ""}
                  className="w-full"
                >
                  <option value="">담당 미정</option>
                  {/* 폐강한 반의 담당이 목록에서 빠졌어도 저장할 때 지워지지 않게 한다. */}
                  {item?.teacher_id && !options.teachers.some((t) => t.id === item.teacher_id) && (
                    <option value={item.teacher_id}>
                      {item.teacher_name}
                    </option>
                  )}
                  {options.teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {nameWithRole(teacher.name, teacher.role)}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="요일">
              {(id) => (
                <ChoiceSelect id={id} name="days" value={item?.days} choices={options.days} />
              )}
            </Field>
            <Field label="시간">
              {(id) => (
                <ChoiceSelect
                  id={id}
                  name="timeSlot"
                  value={item?.time_slot}
                  choices={options.timeSlots}
                />
              )}
            </Field>
            <div className="max-lg:hidden" />
            <Field label="Vocabulary 교재">
              {(id) => (
                <Input
                  id={id}
                  name="vocabBook"
                  list={bookListId("vocab_book")}
                  defaultValue={item?.default_vocab_book ?? ""}
                />
              )}
            </Field>
            <Field label="Writing·Grammar 교재">
              {(id) => (
                <Input
                  id={id}
                  name="wgBook"
                  list={bookListId("wg_book")}
                  defaultValue={item?.default_wg_book ?? ""}
                />
              )}
            </Field>
            <Field label="Reading·Listening 교재">
              {(id) => (
                <Input
                  id={id}
                  name="rlBook"
                  list={bookListId("rl_book")}
                  defaultValue={item?.default_rl_book ?? ""}
                />
              )}
            </Field>
            <div className="col-span-full mt-2 border-t border-border-soft pt-5">
              <h3 className="font-semibold">시험지 기본값</h3>
              <p className="mt-0.5 text-sm">
                이 반의 시험지를 새로 만들 때 처음부터 골라져 있습니다. 만들 때 바꿀 수 있습니다.
              </p>
            </div>
            <TestSettingsFields
              value={
                item
                  ? {
                      questionCount: item.test_question_count,
                      writtenCount: item.test_written_count,
                      difficulty: item.test_difficulty,
                      language: item.test_language,
                    }
                  : DEFAULT_TEST_SETTINGS
              }
            />
          </fieldset>
          <div className="col-span-full has-[>:only-child:empty]:hidden">
            <SaveMessage error={error} />
          </div>
        </form>
      </Card>
    </Section>
  );
}

/** 설정에서 빠진 예전 값도 그대로 보여주고 저장한다. */
function ChoiceSelect({
  id,
  name,
  value,
  choices,
}: {
  id: string;
  name: string;
  value?: string | null;
  choices: string[];
}) {
  const all = value && !choices.includes(value) ? [value, ...choices] : choices;
  return (
    <NativeSelect id={id} name={name} defaultValue={value ?? ""} className="w-full">
      <option value="">선택 안 함</option>
      {all.map((choice) => (
        <option key={choice}>{choice}</option>
      ))}
    </NativeSelect>
  );
}
