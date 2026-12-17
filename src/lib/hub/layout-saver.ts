import type { HubLayout } from "./layout";
import { isSameLayout } from "./layout";

interface LayoutSaverOptions {
  /** The layout the server has now, or null if it could not be read. */
  saved: HubLayout | null;
  save: (layout: HubLayout) => Promise<{ success: boolean }>;
  /** Called when the last change could not be saved. */
  onFailure: (lastSaved: HubLayout | null) => void;
  /** Called when the server has a newer layout to show. */
  onRefresh: (layout: HubLayout) => void;
}

interface LayoutSaver {
  requestSave: (layout: HubLayout) => void;
  /**
   * Takes a layout the server sent later. It is ignored when it brings nothing
   * new, or while the user's own change is being saved.
   */
  refresh: (layout: HubLayout) => void;
}

/**
 * Saves one layout at a time, so that the last change always wins. Changes
 * made during a save wait for it, and only the last of them is sent.
 */
export function createLayoutSaver({
  saved,
  save,
  onFailure,
  onRefresh,
}: LayoutSaverOptions): LayoutSaver {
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

  return {
    requestSave: (layout) => {
      waiting = layout;
      if (!isSaving) void saveWaiting();
    },
    refresh: (layout) => {
      if (isSaving) return;
      if (lastSaved && isSameLayout(lastSaved, layout)) return;
      lastSaved = layout;
      onRefresh(layout);
    },
  };
}
