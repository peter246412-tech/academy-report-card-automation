"use client";

import { useState, type SubmitEvent } from "react";
import { Field, SaveButton, SaveMessage, useSave } from "@/components/app/form";
import { Card, Section } from "@/components/app/page-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { GUARDIAN_RELATIONS, MAX_GUARDIANS, type GuardianRelation } from "@/lib/config/school";
import type { StudentContactRow } from "@/lib/data/school";
import { formatDateTime } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { saveStudentContact } from "../actions";

const FORM_ID = "contact-form";

type Guardian = { key: number; relation: GuardianRelation; phone: string };

function initialValue(contact: StudentContactRow | undefined) {
  const guardians: Guardian[] = (contact?.guardians ?? []).map((item, key) => ({ ...item, key }));
  return {
    phone: contact?.phone ?? "",
    // 적을 칸이 바로 보이도록 한 줄은 비워 둔다.
    guardians:
      guardians.length > 0 ? guardians : [{ key: 0, relation: "mother" as const, phone: "" }],
    carePickup: contact?.care_pickup ?? false,
    careSchool: contact?.care_school ?? "",
    carePhone: contact?.care_phone ?? "",
    careExtension: contact?.care_extension ?? "",
  };
}

export function ContactForm({
  studentId,
  contact,
  canEdit,
}: {
  studentId: string;
  contact: StudentContactRow | undefined;
  canEdit: boolean;
}) {
  const { pending, error, dirty, touch, save } = useSave();
  const [value, setValue] = useState(() => initialValue(contact));
  // 저장하면 서버가 맞춘 번호 형식으로 다시 채운다.
  const [savedAt, setSavedAt] = useState(contact?.updated_at);
  if (savedAt !== contact?.updated_at) {
    setSavedAt(contact?.updated_at);
    setValue(initialValue(contact));
  }

  function change(next: Partial<typeof value>) {
    touch();
    setValue({ ...value, ...next });
  }
  const changeGuardian = (key: number, next: Partial<Guardian>) =>
    change({
      guardians: value.guardians.map((item) => (item.key === key ? { ...item, ...next } : item)),
    });

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    save(() =>
      saveStudentContact({
        ...value,
        studentId,
        guardians: value.guardians.map(({ relation, phone }) => ({ relation, phone })),
        updatedAt: contact?.updated_at ?? null,
      }),
    );
  }

  return (
    <Section
      title="연락처"
      aside={
        contact && `${contact.updated_by_name ?? ""} ${formatDateTime(contact.updated_at)} 수정`
      }
      action={
        canEdit && <SaveButton form={FORM_ID} pending={pending} error={error} dirty={dirty} />
      }
    >
      <Card>
        <form id={FORM_ID} onSubmit={onSubmit}>
          <fieldset disabled={!canEdit} className="flex min-w-0 flex-col gap-6">
            <div className="sm:w-60">
              <Field label="학생 본인 번호 (선택)">
                {(id) => (
                  <PhoneInput id={id} value={value.phone} onChange={(phone) => change({ phone })} />
                )}
              </Field>
            </div>

            <div role="group" aria-label="보호자 번호">
              <p className="mb-1.5 text-sm font-medium">보호자 번호</p>
              <ul className="flex flex-col gap-2.5">
                {value.guardians.map((item, index) => (
                  <li key={item.key} className="flex flex-wrap items-center gap-2.5">
                    <NativeSelect
                      aria-label={`보호자 ${index + 1} 관계`}
                      value={item.relation}
                      onChange={(event) =>
                        changeGuardian(item.key, {
                          relation: event.target.value as GuardianRelation,
                        })
                      }
                      className="w-28"
                    >
                      {Object.entries(GUARDIAN_RELATIONS).map(([relation, label]) => (
                        <option key={relation} value={relation}>
                          {label}
                        </option>
                      ))}
                    </NativeSelect>
                    <div className="w-48">
                      <PhoneInput
                        aria-label={`보호자 ${index + 1} 번호`}
                        value={item.phone}
                        onChange={(phone) => changeGuardian(item.key, { phone })}
                      />
                    </div>
                    {canEdit && (
                      <Button
                        type="button"
                        variant="outline"
                        aria-label={`보호자 ${index + 1} 빼기`}
                        onClick={() =>
                          change({
                            guardians: value.guardians.filter((other) => other.key !== item.key),
                          })
                        }
                      >
                        빼기
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              {canEdit && value.guardians.length < MAX_GUARDIANS && (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-2.5"
                  onClick={() =>
                    change({
                      guardians: [
                        ...value.guardians,
                        {
                          key: Math.max(-1, ...value.guardians.map((item) => item.key)) + 1,
                          relation: "mother",
                          phone: "",
                        },
                      ],
                    })
                  }
                >
                  보호자 번호 추가
                </Button>
              )}
            </div>

            <div>
              <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 font-medium">
                <input
                  type="checkbox"
                  checked={value.carePickup}
                  onChange={(event) => change({ carePickup: event.target.checked })}
                  className="size-5 shrink-0 accent-primary"
                />
                학교 돌봄교실에서 픽업
              </label>
              {value.carePickup && (
                <div className="mt-2 grid gap-4 sm:grid-cols-3">
                  <Field label="학교 이름">
                    {(id) => (
                      <Input
                        id={id}
                        value={value.careSchool}
                        maxLength={100}
                        autoComplete="off"
                        onChange={(event) => change({ careSchool: event.target.value })}
                      />
                    )}
                  </Field>
                  <Field label="돌봄교실 전화번호">
                    {(id) => (
                      <PhoneInput
                        id={id}
                        value={value.carePhone}
                        onChange={(carePhone) => change({ carePhone })}
                      />
                    )}
                  </Field>
                  <Field label="내선 (반 번호)">
                    {(id) => (
                      <Input
                        id={id}
                        value={value.careExtension}
                        maxLength={20}
                        autoComplete="off"
                        onChange={(event) => change({ careExtension: event.target.value })}
                      />
                    )}
                  </Field>
                </div>
              )}
            </div>
            <SaveMessage error={error} />
          </fieldset>
        </form>
      </Card>
    </Section>
  );
}

/** 숫자만 적어도 칸을 벗어나면 010-1234-5678 형태로 바꾼다. */
function PhoneInput({
  value,
  onChange,
  ...props
}: {
  id?: string;
  "aria-label"?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Input
      {...props}
      type="tel"
      autoComplete="off"
      placeholder="010-0000-0000"
      maxLength={30}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={() => {
        const phone = formatPhone(value);
        if (phone && phone !== value) onChange(phone);
      }}
      className="tabular-nums"
    />
  );
}
