"use server";

import { revalidatePath } from "next/cache";

import { parseLayout } from "@/lib/hub/layout";
import { saveHubLayout } from "@/lib/services/hub-layouts";
import { getSession } from "@/lib/session";

/** Saves the order and the hidden cards of the signed-in user's home page. */
export async function saveHubLayoutAction(
  layout: unknown
): Promise<{ success: boolean }> {
  const session = await getSession();
  const parsed = parseLayout(layout);
  if (!session || !parsed) return { success: false };

  try {
    await saveHubLayout(session.user.id, parsed);
  } catch (error) {
    console.error("Could not save the home page layout:", error);
    return { success: false };
  }

  // Also clears the copy of the page the browser shows on "back".
  revalidatePath("/[locale]", "page");
  return { success: true };
}
