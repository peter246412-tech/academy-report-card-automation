import "server-only";
import type { OutputImageId, OutputSettings } from "@/lib/config/output";
import { STAFF_ROLES, type StaffRole } from "@/lib/config/staff";
import { getDb } from "@/lib/db";

export type SavedOutputSettings = { value: OutputSettings; updated_at: string };

export async function getOutputSettings(): Promise<SavedOutputSettings> {
  const [row] = await (await getDb()).list<SavedOutputSettings>("settings", { key: "output" });
  return row;
}

export async function listOutputImages(): Promise<Partial<Record<OutputImageId, string>>> {
  const rows = await (
    await getDb()
  ).list<{ id: OutputImageId; data_url: string }>("output_images");
  return Object.fromEntries(rows.map((row) => [row.id, row.data_url]));
}

export type StaffRow = { email: string; name: string; role: StaffRole };

/** 역할 순서, 그다음 이름순. */
export async function listStaff(): Promise<StaffRow[]> {
  const rows = await (await getDb()).list<StaffRow>("staff_allowlist");
  return rows.sort(
    (a, b) =>
      STAFF_ROLES.indexOf(a.role) - STAFF_ROLES.indexOf(b.role) ||
      a.name.localeCompare(b.name, "ko"),
  );
}

export type StaffRequestRow = { id: string; email: string; name: string; requested_at: string };

/** 승인을 기다리는 계정. 먼저 요청한 순서. 원장에게만 보인다. */
export async function listStaffRequests(): Promise<StaffRequestRow[]> {
  const rows = await (await getDb()).list<StaffRequestRow>("staff_requests");
  return rows.sort((a, b) => a.requested_at.localeCompare(b.requested_at));
}
