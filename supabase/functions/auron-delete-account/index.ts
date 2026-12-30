import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return reply(401, { error: "Bitte erneut anmelden." });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return reply(500, { error: "Backend-Konfiguration unvollständig." });

  try {
    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    const user = userData?.user;
    if (userError || !user) return reply(401, { error: "Sitzung ungültig. Bitte erneut anmelden." });

    const body = await req.json().catch(() => ({}));
    if (body?.confirmation !== "DELETE AURON VAULT ACCOUNT") {
      return reply(400, { error: "Bestätigungstext stimmt nicht." });
    }
    if (typeof body?.password !== "string" || body.password.length < 1) {
      return reply(400, { error: "Kontopasswort fehlt." });
    }
    if (!user.email) return reply(400, { error: "Für dieses Konto ist keine E-Mail-Adresse hinterlegt." });

    // Re-authenticate with the current email/password before performing the destructive action.
    const verifier = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: passwordError } = await verifier.auth.signInWithPassword({
      email: user.email,
      password: body.password,
    });
    if (passwordError) return reply(401, { error: "Kontopasswort ist falsch. Das Konto wurde nicht gelöscht." });

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // Never accept a user id from the request. Delete only the identity from the verified JWT.
    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id, false);
    if (deleteError) {
      return reply(500, { error: "Supabase konnte das Konto nicht löschen: " + deleteError.message });
    }

    return reply(200, { ok: true, deleted: true });
  } catch (_error) {
    return reply(500, { error: "Unerwarteter Backend-Fehler bei der Kontolöschung." });
  }
});
