"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toResult, type ActionResult } from "@/lib/action-result";
import { MAX_IMAGE_BYTES, PAPER_SIZES, REPORT_ITEM_KEYS } from "@/lib/config/output";
import { STAFF_ROLES, type StaffRole } from "@/lib/config/staff";
import { getDb } from "@/lib/db";
import { cleanText, email, id, requiredText } from "@/lib/validation";

const outputSchema = z.object({
  schoolName: requiredText("학원 이름을 입력해 주세요."),
  phone: z.string().transform(cleanText).pipe(z.string().max(100)),
  address: z.string().transform(cleanText).pipe(z.string().max(200)),
  paper: z.enum(PAPER_SIZES),
  show: z.array(z.enum(REPORT_ITEM_KEYS)),
  awardTitle: z.string().transform(cleanText).pipe(z.string().max(100)),
  // 상장 본문은 줄바꿈을 그대로 둔다.
  awardBody: z
    .string()
    .transform((value) => value.normalize("NFC").replace(/\r\n/g, "\n").trim())
    .pipe(z.string().max(1000, "상장 본문은 1000자까지 적을 수 있습니다.")),
});

export async function saveOutputSettings(
  value: z.input<typeof outputSchema>,
  expectedUpdatedAt: string,
): Promise<ActionResult> {
  return toResult("settings", async () => {
    await (await getDb()).call("save_output_settings", {
      p_value: outputSchema.parse(value),
      p_expected_updated_at: z.string().parse(expectedUpdatedAt),
    });
    revalidatePath("/settings");
  });
}

const imageSchema = z.object({
  id: z.enum(["logo", "seal"]),
  dataUrl: z
    .string()
    .regex(/^data:image\/(png|jpeg);base64,/, "PNG나 JPG 이미지를 골라 주세요.")
    .max(Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 30, "500KB 이하 이미지를 골라 주세요.")
    .nullable(),
});

/** dataUrl이 null이면 지운다. */
export async function saveOutputImage(input: z.input<typeof imageSchema>): Promise<ActionResult> {
  return toResult("settings", async () => {
    const image = imageSchema.parse(input);
    await (await getDb()).call("save_output_image", {
      p_id: image.id,
      p_data_url: image.dataUrl,
    });
    revalidatePath("/settings");
  });
}

const role = z.enum(STAFF_ROLES, "역할을 골라 주세요.");
const staffSchema = z.object({
  email,
  name: requiredText("이름을 입력해 주세요."),
  role,
});

export async function addStaff(input: z.input<typeof staffSchema>): Promise<ActionResult> {
  return toResult("staff", async () => {
    const staff = staffSchema.parse(input);
    await (await getDb()).call("add_staff", {
      p_email: staff.email,
      p_name: staff.name,
      p_role: staff.role,
    });
    revalidatePath("/", "layout");
  });
}

export async function removeStaff(address: string): Promise<ActionResult> {
  return toResult("staff", async () => {
    await (await getDb()).call("remove_staff", { p_email: z.string().parse(address) });
    revalidatePath("/", "layout");
  });
}

export async function setStaffRole(
  address: string,
  next: StaffRole,
  expected: StaffRole,
): Promise<ActionResult> {
  return toResult("staff", async () => {
    await (await getDb()).call("set_staff_role", {
      p_email: z.string().parse(address),
      p_role: role.parse(next),
      p_expected_role: role.parse(expected),
    });
    revalidatePath("/", "layout");
  });
}

export async function approveStaff(input: {
  id: string;
  name: string;
  role: StaffRole;
}): Promise<ActionResult> {
  return toResult("staff", async () => {
    await (await getDb()).call("approve_staff", {
      p_id: id.parse(input.id),
      p_name: requiredText("이름을 입력해 주세요.").parse(input.name),
      p_role: role.parse(input.role),
    });
    revalidatePath("/", "layout");
  });
}

export async function declineStaff(requestId: string): Promise<ActionResult> {
  return toResult("staff", async () => {
    await (await getDb()).call("decline_staff", { p_id: id.parse(requestId) });
    revalidatePath("/", "layout");
  });
}
