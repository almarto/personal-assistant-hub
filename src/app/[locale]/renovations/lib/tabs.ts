export const TABS = [
  "summary",
  "groups",
  "tasks",
  "budgets",
  "loans",
  "payments",
] as const;

export type Tab = (typeof TABS)[number];

/** The section in the address, or the summary if there is none or it is unknown. */
export function parseTab(value: string | null): Tab {
  return TABS.find((tab) => tab === value) ?? "summary";
}
