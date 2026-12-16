import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./session-end", () => ({ goToSignIn: vi.fn() }));

import { fetchWithSession } from "./fetch-with-session";
import { goToSignIn } from "./session-end";

describe("fetchWithSession", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.mocked(goToSignIn).mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("goes to sign in on a 401", async () => {
    const response = new Response(null, { status: 401 });
    fetchMock.mockResolvedValue(response);

    expect(await fetchWithSession("/api/things", { method: "POST" })).toBe(response);
    expect(fetchMock).toHaveBeenCalledWith("/api/things", { method: "POST" });
    expect(goToSignIn).toHaveBeenCalledTimes(1);
  });

  it.each([200, 403, 500])("leaves a %i to the caller", async (status) => {
    fetchMock.mockResolvedValue(new Response(null, { status }));

    expect((await fetchWithSession("/api/things")).status).toBe(status);
    expect(goToSignIn).not.toHaveBeenCalled();
  });

  it("leaves a failed request to the caller", async () => {
    const offline = new TypeError("Failed to fetch");
    fetchMock.mockRejectedValue(offline);

    await expect(fetchWithSession("/api/things")).rejects.toBe(offline);
    expect(goToSignIn).not.toHaveBeenCalled();
  });
});
