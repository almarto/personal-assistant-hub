"use server";

import { revalidatePath } from "next/cache";

import {
  assertCanManageBaby,
  getBabyShares,
  getPotentialShareUsers,
  shareBaby,
  unshareBaby,
  updateBaby,
} from "@/lib/services/babies";
import { getSession } from "@/lib/session";

/** Server actions are public endpoints, so each one has to check its caller. */
async function requireBabyManager(babyId: string) {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  await assertCanManageBaby(babyId, session.user.id);
}

export async function updateBabyAction(
  babyId: string,
  data: { name?: string; birthDate?: string }
) {
  const session = await getSession();

  if (!session) {
    return { success: false, error: "Unauthorized" };
  }

  try {
    await updateBaby({
      id: babyId,
      userId: session.user.id,
      ...data,
    });
    revalidatePath(`/baby/${babyId}`);
    revalidatePath("/");
    return { success: true };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function shareBabyAction(
  babyId: string,
  targetUserId: string,
  role: "parent" | "caregiver"
) {
  try {
    await requireBabyManager(babyId);
    await shareBaby(babyId, targetUserId, role);
    revalidatePath("/");
    return { success: true };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function unshareBabyAction(babyId: string, userId: string) {
  try {
    await requireBabyManager(babyId);
    await unshareBaby(babyId, userId);
    revalidatePath("/");
    return { success: true };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function getSharesAction(babyId: string) {
  await requireBabyManager(babyId);
  return await getBabyShares(babyId);
}

export async function getPotentialShareUsersAction(babyId: string) {
  await requireBabyManager(babyId);
  return await getPotentialShareUsers(babyId);
}
