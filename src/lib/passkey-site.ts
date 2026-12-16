/** Passkeys survive a move to any other address under this domain. */
const MAIN_DOMAIN = "almarto.es";
const MAIN_ORIGINS = [`https://${MAIN_DOMAIN}`, `https://www.${MAIN_DOMAIN}`];
const LOCAL_URL = "https://localhost:3000";

export interface PasskeySite {
  /** The domain that passkeys belong to. Changing it invalidates them all. */
  rpID: string;
  /** The addresses the app may be opened at to use them. */
  origin: string[];
}

export function passkeySite(baseUrl: string | undefined): PasskeySite {
  const { hostname, origin } = new URL(baseUrl || LOCAL_URL);
  const isMainDomain =
    hostname === MAIN_DOMAIN || hostname.endsWith(`.${MAIN_DOMAIN}`);

  if (!isMainDomain) return { rpID: hostname, origin: [origin] };
  return {
    rpID: MAIN_DOMAIN,
    origin: [...new Set([origin, ...MAIN_ORIGINS])],
  };
}
