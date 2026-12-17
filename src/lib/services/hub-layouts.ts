import { query } from "@/lib/db";
import type { HubCardId } from "@/lib/hub/cards";
import type { HubLayout } from "@/lib/hub/layout";
import { completeLayout } from "@/lib/hub/layout";

/**
 * The user's home page, or null if it cannot be read. The caller must not treat
 * that as the default order: saving it would replace the user's own.
 */
export async function getHubLayout(
  userId: string,
  available: HubCardId[]
): Promise<HubLayout | null> {
  try {
    const result = await query(
      "SELECT visible, hidden FROM hub_layouts WHERE user_id = $1",
      [userId]
    );
    return completeLayout(result.rows[0] ?? null, available);
  } catch (error) {
    console.error("Could not read the home page layout:", error);
    return null;
  }
}

export async function saveHubLayout(
  userId: string,
  { visible, hidden }: HubLayout
): Promise<void> {
  await query(
    `INSERT INTO hub_layouts (user_id, visible, hidden)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE
     SET visible = EXCLUDED.visible, hidden = EXCLUDED.hidden, updated_at = NOW()`,
    [userId, visible, hidden]
  );
}
