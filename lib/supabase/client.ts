import { createBrowserClient } from "@supabase/ssr";
import type { AuthError, Session, User } from "@supabase/supabase-js";

let client: ReturnType<typeof createBrowserClient> | undefined;
let verifiedSession: { accessToken: string; user: User } | undefined;
let pendingSession: Promise<Session> | undefined;

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Falta configurar Supabase. Consulta el README.");
  client ??= createBrowserClient(url, key);
  return client;
}

function isInvalidSession(error: AuthError) {
  return error.name === "AuthSessionMissingError" ||
    error.status === 401 || error.status === 403 ||
    error.code === "user_not_found" || error.code === "session_not_found" ||
    error.code === "refresh_token_not_found" || error.code === "refresh_token_already_used" ||
    error.code === "bad_jwt";
}

async function resolveSession(): Promise<Session> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getSession();
  if (error && !isInvalidSession(error)) throw error;

  const session = data.session;
  if (session && !error) {
    // Revalidate when the SDK rotates the access token. Authorization remains in Supabase RLS/RPCs.
    if (verifiedSession && verifiedSession.accessToken === session.access_token) {
      return { ...session, user: verifiedSession.user };
    }

    const { data: verified, error: verificationError } = await supabase.auth.getUser(session.access_token);
    if (!verificationError && verified.user) {
      verifiedSession = { accessToken: session.access_token, user: verified.user };
      return { ...session, user: verified.user };
    }
    // A temporary network error must not discard a valid player's identity.
    if (verificationError && !isInvalidSession(verificationError)) throw verificationError;
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError && !isInvalidSession(signOutError)) throw signOutError;
  }

  verifiedSession = undefined;
  const { data: signedIn, error: signInError } = await supabase.auth.signInAnonymously();
  if (signInError || !signedIn.session) throw signInError ?? new Error("No se pudo crear la sesión anónima");
  verifiedSession = { accessToken: signedIn.session.access_token, user: signedIn.session.user };
  return signedIn.session;
}

export function ensureAnonymousSession(): Promise<Session> {
  pendingSession ??= resolveSession().finally(() => { pendingSession = undefined; });
  return pendingSession;
}
