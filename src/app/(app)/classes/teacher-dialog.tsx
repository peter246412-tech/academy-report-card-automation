"use client";

import { useState, type SubmitEvent } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Field, formValues, SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { STAFF_ROLE_LABELS, TEACHER_ROLES } from "@/lib/config/staff";
import type { TeacherRow } from "@/lib/data/school";
import { saveTeacher } from "./teacher-actions";

/** teacher가 없으면 새로 추가한다. */
export function TeacherDialog({ teacher }: { teacher?: TeacherRow }) {
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();
  const ownRole = teacher?.role === "assistant" ? "assistant" : "teacher";

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(
      () =>
        saveTeacher({
          id: teacher?.id ?? null,
          name: value("name"),
          email: value("email"),
          role: teacher?.has_account ? ownRole : (value("role") as typeof ownRole),
          isActive: true,
          updatedAt: teacher?.updated_at ?? null,
        }),
      () => setOpen(false),
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size={teacher ? "default" : "lg"}
          aria-label={teacher && `${teacher.name} 수정`}
        >
          {teacher ? "수정" : "담당 추가"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{teacher ? "담당 정보 수정" : "담당 추가"}</DialogTitle>
          <DialogDescription>
            직원으로 등록된 선생님과 조교는 목록에 저절로 나옵니다. 계정이 없는 사람만 여기에서
            추가해 주세요.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field label="이름">
            {(id) => (
              <Input id={id} name="name" defaultValue={teacher?.name} autoComplete="off" required />
            )}
          </Field>
          {teacher?.has_account ? (
            <p className="text-sm">
              역할: {STAFF_ROLE_LABELS[teacher.role]}. 직원 계정의 역할이라 원장님이 직원 목록에서
              바꿉니다.
            </p>
          ) : (
            <Field label="역할">
              {(id) => (
                <NativeSelect id={id} name="role" defaultValue={ownRole} className="w-full">
                  {TEACHER_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {STAFF_ROLE_LABELS[role]}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
          )}
          <Field label="이메일 (선택)">
            {(id) => (
              <Input
                id={id}
                name="email"
                type="email"
                defaultValue={teacher?.email ?? ""}
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </Field>
          {teacher?.email && (
            <p className="text-sm">
              {teacher.has_account
                ? "직원 계정과 연결되어 있습니다."
                : "직원으로 등록하지 않은 이메일이라 아직 로그인할 수 없습니다."}
            </p>
          )}
          <SaveMessage error={error} />
          <div className="flex justify-end gap-2">
            {teacher && (
              <ConfirmDialog
                trigger={
                  <Button type="button" variant="outline" className="mr-auto" disabled={pending}>
                    목록에서 빼기
                  </Button>
                }
                title={`${teacher.name}님을 담당 목록에서 뺄까요?`}
                confirmLabel="목록에서 빼기"
                onConfirm={async () => {
                  const result = await saveTeacher({
                    id: teacher.id,
                    name: teacher.name,
                    email: teacher.email ?? "",
                    role: ownRole,
                    isActive: false,
                    updatedAt: teacher.updated_at,
                  });
                  if (result.ok) setOpen(false);
                  return result;
                }}
              >
                담당을 고를 때 더 이상 나오지 않습니다. 지난 담당 기록은 그대로 남습니다.
              </ConfirmDialog>
            )}
            <Button type="submit" disabled={pending}>
              {pending ? "저장 중" : teacher ? "저장하기" : "추가하기"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
