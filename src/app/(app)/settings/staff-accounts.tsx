"use client";

import { useState, type ReactElement, type SubmitEvent } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { DataTable, Td, Th } from "@/components/app/data-table";
import { Field, formValues, SaveMessage, useSave } from "@/components/app/form";
import { Section } from "@/components/app/page-layout";
import { ViewOnly } from "@/components/app/view-only";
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
import type { ActionResult } from "@/lib/action-result";
import {
  STAFF_ROLE_DESCRIPTIONS,
  STAFF_ROLE_LABELS,
  STAFF_ROLES,
  type StaffRole,
} from "@/lib/config/staff";
import type { StaffRequestRow, StaffRow } from "@/lib/data/settings";
import { formatDateTime } from "@/lib/dates";
import { addStaff, approveStaff, declineStaff, removeStaff, setStaffRole } from "./actions";

export function StaffAccounts({
  staff,
  requests,
  canEdit,
}: {
  staff: StaffRow[];
  requests: StaffRequestRow[];
  canEdit: boolean;
}) {
  return (
    <div className="flex flex-col gap-10">
      {canEdit ? (
        <Section title="승인 대기" aside={`${requests.length}명`}>
          {requests.length === 0 ? (
            <p className="rounded-xl border bg-card px-5 py-5">
              승인을 기다리는 사람이 없습니다. 새 직원이 구글 계정으로 로그인하면 여기에 나옵니다.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {requests.map((request) => (
                <PendingRequest key={request.id} request={request} />
              ))}
            </ul>
          )}
        </Section>
      ) : (
        <div className="-mb-5">
          <ViewOnly permission="staff" what="직원 승인과 역할은" />
        </div>
      )}

      <Section
        title="직원"
        aside={`${staff.length}명`}
        action={
          canEdit && (
            <StaffDialog
              trigger={<Button variant="outline">이메일로 직원 추가</Button>}
              title="이메일로 직원 추가"
              description="이메일을 미리 등록해 두면 그 구글 계정은 승인을 기다리지 않고 바로 쓸 수 있습니다."
              submitLabel="추가하기"
              withEmail
              onSubmit={({ name, email, role }) => addStaff({ name, email, role })}
            />
          )
        }
      >
        <DataTable>
          <thead>
            <tr>
              <Th>이름</Th>
              <Th>이메일</Th>
              <Th>역할</Th>
              {canEdit && (
                <Th>
                  <span className="sr-only">관리</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {staff.map((row) => (
              <tr key={row.email}>
                <Td className="font-semibold">{row.name}</Td>
                <Td className="whitespace-normal break-all">{row.email}</Td>
                <Td>{STAFF_ROLE_LABELS[row.role]}</Td>
                {canEdit && (
                  <Td className="py-1.5">
                    <div className="flex justify-end gap-2">
                      <ChangeRole row={row} />
                      <RemoveStaff row={row} />
                    </div>
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </DataTable>
      </Section>
    </div>
  );
}

function PendingRequest({ request }: { request: StaffRequestRow }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-notice-border bg-card px-5 py-4">
      <div className="min-w-0">
        <p className="font-semibold">{request.name}</p>
        <p className="mt-0.5 text-sm break-all">{request.email}</p>
        <p className="mt-0.5 text-sm text-secondary-foreground tabular-nums">
          {formatDateTime(request.requested_at)} 요청
        </p>
      </div>
      <div className="flex gap-2">
        <ConfirmDialog
          trigger={
            <Button variant="outline" aria-label={`${request.name} 거절하기`}>
              거절하기
            </Button>
          }
          title={`${request.name} 님의 요청을 거절할까요?`}
          confirmLabel="거절하기"
          onConfirm={() => declineStaff(request.id)}
        >
          {request.email} 계정은 학원 자료를 볼 수 없고 목록에서 빠집니다. 그 사람이 다시 승인을
          요청할 수는 있습니다.
        </ConfirmDialog>
        <StaffDialog
          trigger={
            <Button variant="outline" aria-label={`${request.name} 승인하기`}>
              승인하기
            </Button>
          }
          title="직원으로 승인"
          description={`${request.email} 계정에 맡길 역할을 골라 주세요. 승인하면 바로 학원 자료를 볼 수 있습니다.`}
          submitLabel="승인하기"
          name={request.name}
          onSubmit={({ name, role }) => approveStaff({ id: request.id, name, role })}
        />
      </div>
    </li>
  );
}

/** 이름과 역할을 정해 직원으로 등록한다. */
function StaffDialog({
  trigger,
  title,
  description,
  submitLabel,
  name,
  withEmail = false,
  onSubmit,
}: {
  trigger: ReactElement;
  title: string;
  description: string;
  submitLabel: string;
  name?: string;
  withEmail?: boolean;
  onSubmit: (value: { name: string; email: string; role: StaffRole }) => Promise<ActionResult>;
}) {
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(
      () =>
        onSubmit({
          name: value("name"),
          email: value("email"),
          role: value("role") as StaffRole,
        }),
      () => setOpen(false),
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="이름">
            {(id) => <Input id={id} name="name" defaultValue={name} autoComplete="off" required />}
          </Field>
          {withEmail && (
            <Field label="구글 이메일">
              {(id) => (
                <Input
                  id={id}
                  name="email"
                  type="email"
                  autoComplete="off"
                  spellCheck={false}
                  required
                />
              )}
            </Field>
          )}
          <RoleChoice />
          <SaveMessage error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              취소
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "저장 중" : submitLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RoleChoice({ defaultValue }: { defaultValue?: StaffRole }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">역할</legend>
      <div className="flex flex-col gap-2">
        {STAFF_ROLES.map((role) => (
          <label
            key={role}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-input px-3.5 py-2 has-checked:border-gold has-checked:bg-muted"
          >
            <input
              type="radio"
              name="role"
              value={role}
              defaultChecked={role === defaultValue}
              required
              className="size-5 shrink-0 accent-primary"
            />
            <span className="text-sm">
              <span className="font-semibold">{STAFF_ROLE_LABELS[role]}</span>{" "}
              {STAFF_ROLE_DESCRIPTIONS[role]}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ChangeRole({ row }: { row: StaffRow }) {
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const role = formValues(event.currentTarget)("role") as StaffRole;
    if (role === row.role) return setOpen(false);
    save(
      () => setStaffRole(row.email, role, row.role),
      () => setOpen(false),
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" aria-label={`${row.name} 역할 바꾸기`}>
          역할 바꾸기
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{row.name} 역할 바꾸기</DialogTitle>
          <DialogDescription>
            지금은 {STAFF_ROLE_LABELS[row.role]}입니다. 바꾸면 할 수 있는 일이 바로 달라집니다. 이미
            입력한 기록은 그대로 남습니다.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <RoleChoice defaultValue={row.role} />
          <SaveMessage error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              취소
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "저장 중" : "역할 바꾸기"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RemoveStaff({ row }: { row: StaffRow }) {
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" aria-label={`${row.name} 삭제하기`}>
          삭제하기
        </Button>
      }
      title={`${row.name} 계정을 삭제할까요?`}
      confirmLabel="삭제하기"
      onConfirm={() => removeStaff(row.email)}
    >
      {row.email} 계정은 바로 이용할 수 없게 됩니다. 담당 반과 입력한 기록은 그대로 남습니다. 다시
      쓰게 하려면 승인하거나 이메일을 새로 추가해야 합니다.
    </ConfirmDialog>
  );
}
