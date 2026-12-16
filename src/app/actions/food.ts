"use server";

import { revalidatePath } from "next/cache";

import {
  addFoodEntry,
  CreateFoodEntryParams,
  deleteFoodEntry,
  getFoodEntries,
} from "@/lib/services/foods";
import { getSession } from "@/lib/session";

export async function addFoodEntryAction(
  babyId: string,
  data: Omit<CreateFoodEntryParams, "babyId" | "userId">
) {
  const session = await getSession();

  if (!session) {
    return { success: false, error: "Unauthorized" };
  }

  try {
    await addFoodEntry({
      babyId,
      userId: session.user.id,
      ...data,
    });
    revalidatePath(`/baby/${babyId}`);
    return { success: true };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function getFoodEntriesAction(babyId: string) {
  const session = await getSession();

  if (!session) {
    throw new Error("Unauthorized");
  }

  return await getFoodEntries(babyId, session.user.id);
}

export async function deleteFoodEntryAction(foodId: string, babyId: string) {
  const session = await getSession();

  if (!session) {
    return { success: false, error: "Unauthorized" };
  }

  try {
    await deleteFoodEntry(foodId, session.user.id);
    revalidatePath(`/baby/${babyId}`);
    return { success: true };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}
