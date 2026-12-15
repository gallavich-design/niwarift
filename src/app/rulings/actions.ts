"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { deleteRuling } from "@/lib/rulings/service";
import { requireAdmin } from "@/lib/currentUser";

import type { Result } from "@/lib/result";

export async function removeRuling(id: string): Promise<Result> {
  await requireAdmin();
  await deleteRuling(db, id);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
