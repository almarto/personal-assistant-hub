import { goToSignIn } from "./session-end";

const UNAUTHORIZED = 401;

/** `fetch` for the app's own API: goes to sign in when there is no session. */
export async function fetchWithSession(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const response = await fetch(input, init);
  if (response.status === UNAUTHORIZED) goToSignIn();
  return response;
}
