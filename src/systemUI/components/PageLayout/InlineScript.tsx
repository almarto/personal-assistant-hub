/**
 * Runs while the browser reads the page, before anything is painted. React
 * doesn't run scripts it adds later, hence the inert type in the browser.
 * From Next's guide on preventing a flash before hydration.
 */
export function InlineScript({ code }: { code: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: code }}
    />
  );
}
