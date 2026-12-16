/** The address without its query and fragment, which can hold private text. */
export function withoutQuery(url: string): string {
  return url.replace(/[?#].*$/, "");
}
