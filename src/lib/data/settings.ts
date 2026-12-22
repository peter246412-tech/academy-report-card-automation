import "server-only";
import type { StaffRole } from "@/lib/auth/viewer";
import type { OutputImageId, OutputSettings } from "@/lib/config/output";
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

/** 원장부터, 그다음 이름순. */
export async function listStaff(): Promise<StaffRow[]> {
  const rows = await (await getDb()).list<StaffRow>("staff_allowlist");
  return rows.sort(
    (a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name, "ko"),
  );
}
