/** Spanish legal-form suffixes removed from the end of a store name. */
const LEGAL_FORM_TOKENS = new Set(["sa", "sl", "slu", "sau"]);

/**
 * Key used to recognise the same store across documents:
 * "  Leroy Merlín España S.L.U. " → "leroy merlin espana".
 */
export function normalizeStoreName(name: string): string {
  const tokens = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.,]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  while (tokens.length > 1 && LEGAL_FORM_TOKENS.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  return tokens.join(" ");
}
