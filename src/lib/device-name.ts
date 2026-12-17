/** Suggests a name for a passkey. iPads say they are Macs, but have touch. */
export function deviceName(userAgent: string, maxTouchPoints: number): string {
  if (userAgent.includes("iPhone")) return "iPhone";
  if (userAgent.includes("iPad")) return "iPad";
  if (userAgent.includes("Macintosh")) return maxTouchPoints > 1 ? "iPad" : "Mac";
  if (userAgent.includes("Android")) return "Android";
  if (userAgent.includes("Windows")) return "Windows";
  return "Passkey";
}

export function thisDeviceName(): string {
  return deviceName(navigator.userAgent, navigator.maxTouchPoints);
}
