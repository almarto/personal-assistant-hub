const BANK_TINTS = [
  "#dbe7f6",
  "#e3f1e6",
  "#ececec",
  "#e0f2ef",
  "#fde8d7",
  "#e8e4f6",
] as const;

/** `amount` is a decimal string; display only, never for arithmetic. */
export function formatMoney(
  amount: string,
  currency: string,
  locale: string,
  options: { signed?: boolean } = {}
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    signDisplay: options.signed ? "exceptZero" : "auto",
  }).format(Number(amount));
}

export function formatDateTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function formatDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
    new Date(iso)
  );
}

export function capitalize(text: string, locale: string): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** `month` is `YYYY-MM`; the result reads well inside a sentence. */
export function formatMonth(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}

/** Whole amounts go without decimals; without a currency, plain numbers. */
export function formatAmountRange(
  min: number | null,
  max: number | null,
  currency: string | null,
  locale: string
): { kind: "between" | "from" | "to"; label: string } | null {
  const isWhole = Number.isInteger(min ?? 0) && Number.isInteger(max ?? 0);
  const format = new Intl.NumberFormat(locale, {
    ...(currency ? { style: "currency", currency } : {}),
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  });
  if (min !== null && max !== null) {
    // formatRange marks equal ends as approximate ("~50").
    const label =
      min === max ? format.format(min) : format.formatRange(min, max);
    return { kind: "between", label };
  }
  if (min !== null) return { kind: "from", label: format.format(min) };
  if (max !== null) return { kind: "to", label: format.format(max) };
  return null;
}

export function countryName(code: string, locale: string): string {
  return new Intl.DisplayNames(locale, { type: "region" }).of(code) ?? code;
}

const DEFAULT_COUNTRY = "ES";

/** The country preselected in the bank picker, if it has any banks. */
export function defaultCountry(codes: string[]): string | null {
  return codes.includes(DEFAULT_COUNTRY) ? DEFAULT_COUNTRY : null;
}

export function bankInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`
      : name.trim().slice(0, 2);
  return letters.toUpperCase();
}

export function bankTint(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return BANK_TINTS[hash % BANK_TINTS.length];
}

/** Identifies a bank across the picker and the connected list. */
export function bankKey(bank: { name: string; country: string }): string {
  return `${bank.country}:${bank.name}`;
}
