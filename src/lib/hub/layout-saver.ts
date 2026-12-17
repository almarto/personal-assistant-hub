import type { HubLayout } from "./layout";

interface LayoutSaverOptions {
  /** The layout the server has now. */
  saved: HubLayout;
  save: (layout: HubLayout) => Promise<{ success: boolean }>;
  /** Called when the last change could not be saved. */
  onFailure: (lastSaved: HubLayout) => void;
}

/**
 * Saves one layout at a time, so that the last change always wins. Changes
 * made during a save wait for it, and only the last of them is sent.
 */
export function createLayoutSaver({
  saved,
  save,
  onFailure,
}: LayoutSaverOptions): (layout: HubLayout) => void {
  let lastSaved = saved;
  let waiting: HubLayout | null = null;
  let isSaving = false;

  async function trySave(layout: HubLayout): Promise<boolean> {
    try {
      return (await save(layout)).success;
    } catch (error) {
      console.error("Could not send the home page layout:", error);
      return false;
    }
  }

  async function saveWaiting(): Promise<void> {
    isSaving = true;
    while (waiting) {
      const layout: HubLayout = waiting;
      waiting = null;
      if (await trySave(layout)) {
        lastSaved = layout;
      } else if (!waiting) {
        onFailure(lastSaved);
      }
    }
    isSaving = false;
  }

  return (layout) => {
    waiting = layout;
    if (!isSaving) void saveWaiting();
  };
}
