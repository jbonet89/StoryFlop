import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  getUser: vi.fn(),
  signOut: vi.fn(),
  signInAnonymously: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({ createBrowserClient: () => ({ auth }) }));

const user = { id: "player" };
const session = { access_token: "first-token", user };

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-key");
  auth.getSession.mockResolvedValue({ data: { session }, error: null });
  auth.getUser.mockResolvedValue({ data: { user }, error: null });
});

describe("anonymous session reuse", () => {
  it("verifies each token once, including simultaneous requests, and uses the verified identity", async () => {
    const { ensureAnonymousSession } = await import("@/lib/supabase/client");
    const results = await Promise.all([ensureAnonymousSession(), ensureAnonymousSession()]);
    expect(results).toEqual([session, session]);
    expect(auth.getUser).toHaveBeenCalledTimes(1);

    auth.getSession.mockResolvedValue({ data: { session: { ...session, user: { id: "unverified" } } }, error: null });
    expect((await ensureAnonymousSession()).user.id).toBe("player");
    expect(auth.getUser).toHaveBeenCalledTimes(1);

    auth.getSession.mockResolvedValue({ data: { session: { ...session, access_token: "refreshed-token" } }, error: null });
    await ensureAnonymousSession();
    expect(auth.getUser).toHaveBeenCalledTimes(2);
    expect(auth.getUser).toHaveBeenLastCalledWith("refreshed-token");
  });

  it("shares a new anonymous session and does not immediately reverify it", async () => {
    auth.getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    auth.signInAnonymously.mockResolvedValue({ data: { session }, error: null });
    const { ensureAnonymousSession } = await import("@/lib/supabase/client");
    await Promise.all([ensureAnonymousSession(), ensureAnonymousSession()]);
    await ensureAnonymousSession();
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(1);
    expect(auth.getUser).not.toHaveBeenCalled();
  });

  it("recreates a deleted session but preserves it on transient authentication errors", async () => {
    const { ensureAnonymousSession } = await import("@/lib/supabase/client");
    const temporaryError = { status: 503, message: "Unavailable" };
    auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: temporaryError });
    await expect(ensureAnonymousSession()).rejects.toEqual(temporaryError);
    expect(auth.signOut).not.toHaveBeenCalled();

    const invalidSession = { status: 403, code: "session_not_found" };
    auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: invalidSession });
    auth.signOut.mockResolvedValue({ error: null });
    const replacement = { ...session, access_token: "replacement", user: { id: "new-player" } };
    auth.signInAnonymously.mockResolvedValue({ data: { session: replacement }, error: null });
    expect(await ensureAnonymousSession()).toEqual(replacement);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("does not create another player when token refresh temporarily fails", async () => {
    const error = { status: 503, message: "Unavailable" };
    auth.getSession.mockResolvedValueOnce({ data: { session: null }, error });
    const { ensureAnonymousSession } = await import("@/lib/supabase/client");
    await expect(ensureAnonymousSession()).rejects.toEqual(error);
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
    await expect(ensureAnonymousSession()).resolves.toEqual(session);
  });
});
