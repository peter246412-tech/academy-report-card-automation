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
import type { TeacherRow } from "@/lib/data/school";
import { saveTeacher } from "./teacher-actions";

/** teacher가 없으면 새로 추가한다. */
export function TeacherDialog({
  teacher,
  onRemoved,
}: {
  teacher?: TeacherRow;
  onRemoved?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(
      () =>
        saveTeacher({
          id: teacher?.id ?? null,
          name: value("name"),
          email: value("email"),
          isActive: true,
          updatedAt: teacher?.updated_at ?? null,
        }),
      () => setOpen(false),
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size={teacher ? "default" : "lg"}>
          {teacher ? "선생님 정보 수정" : "선생님 추가"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{teacher ? "선생님 정보 수정" : "선생님 추가"}</DialogTitle>
          <DialogDescription>
            이름만 적어도 반을 맡길 수 있습니다. 로그인할 수 있게 하려면 [설정]의 [계정·권한]에서
            직원으로 추가해 주세요.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field label="이름">
            {(id) => (
              <Input id={id} name="name" defaultValue={teacher?.name} autoComplete="off" required />
            )}
          </Field>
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
                title={`${teacher.name} 선생님을 목록에서 뺄까요?`}
                confirmLabel="목록에서 빼기"
                onConfirm={async () => {
                  const result = await saveTeacher({
                    id: teacher.id,
                    name: teacher.name,
                    email: teacher.email ?? "",
                    isActive: false,
                    updatedAt: teacher.updated_at,
                  });
                  if (result.ok) {
                    setOpen(false);
                    onRemoved?.();
                  }
                  return result;
                }}
              >
                담당 선생님을 고를 때 더 이상 나오지 않습니다. 지난 담당 기록은 그대로 남습니다.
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
