import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Méthode non autorisée." }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return respond({ error: "Connexion requise." }, 401);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) {
      return respond({ error: "Configuration serveur incomplète." }, 500);
    }

    const token = authHeader.slice(7);
    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user || !user.email_confirmed_at) {
      return respond({ error: "Adresse e-mail non confirmée ou session invalide." }, 401);
    }
    if ((user.email ?? "").toLowerCase() !== "kokoubrekun@gmail.com") {
      return respond({ error: "Cette inscription initiale n'est pas autorisée." }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const restaurantName = typeof body.restaurantName === "string" ? body.restaurantName.trim() : "";
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    if (!restaurantName || restaurantName.length > 60 || !displayName || displayName.length > 80) {
      return respond({ error: "Nom du restaurant ou du directeur invalide." }, 400);
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: restaurantId, error } = await admin.schema("private").rpc("bootstrap_vorak_director", {
      p_user_id: user.id,
      p_email: user.email,
      p_restaurant_name: restaurantName,
      p_display_name: displayName,
      p_login_alias: "directeur.bongout@vorak.app",
    });
    if (error) {
      const message = error.message.includes("already been configured")
        ? "La configuration initiale de VORAK existe déjà."
        : "Impossible de finaliser la création du profil.";
      return respond({ error: message }, 409);
    }

    return respond({
      success: true,
      restaurantId,
      displayName,
      loginAlias: "directeur.bongout@vorak.app",
    });
  } catch {
    return respond({ error: "Une erreur inattendue est survenue." }, 500);
  }
});
