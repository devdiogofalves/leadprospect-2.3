// Enfileira todos os leads enriquecidos (WhatsApp confirmado) na fila de disparo.
// Aceita { mensagem?: string } — se não vier, usa uma saudação padrão.
// Evita duplicatas: só insere leads que ainda não estão na fila.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
function json(d: any, s = 200) {
  return new Response(JSON.stringify(d), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

const MSG_PADRAO =
  "Olá! Tudo bem? Aqui é da equipe LeadsProspect. Gostaríamos de conversar com você — podemos ajudar em algo hoje?";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
  const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const isAdminCall = authHeader === `Bearer ${SR}`;

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, SR);
  let userId: string | null = null;
  if (isAdminCall) {
    userId = new URL(req.url).searchParams.get("user_id") ?? null;
  } else {
    const uc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await uc.auth.getUser();
    userId = user?.id ?? null;
  }
  if (!userId) return json({ error: "user_id obrigatório" }, 400);

  let body: any = {};
  try { body = await req.json(); } catch { body = {}; }
  const mensagem = String(body.mensagem ?? MSG_PADRAO).trim() || MSG_PADRAO;
  const soWhatsapp = body.so_whatsapp !== false; // padrão: só WhatsApp confirmado

  // Leads enriquecidos do usuário
  let q = admin.from("leads")
    .select("id, user_id, nome_empresa, telefone, whatsapp_ok")
    .eq("user_id", userId)
    .not("telefone", "is", null);
  if (soWhatsapp) q = q.eq("whatsapp_ok", true);
  const { data: leads, error } = await q.limit(500);
  if (error) return json({ error: error.message }, 500);

  // Já enfileirados (pendentes)
  const { data: jaNaFila } = await admin
    .from("dispatch_queue")
    .select("source_id")
    .eq("user_id", userId)
    .in("status", ["pending", "queued"]);
  const existentes = new Set((jaNaFila ?? []).map((r: any) => r.source_id));

  const novos = (leads ?? []).filter((l: any) => !existentes.has(l.id));
  // Anti-ban: delay gaussiano entre min_delay e max_delay do tenant (padrão 45–180s)
  const { data: cfg } = await admin.from("dispatch_settings").select("min_delay_seconds, max_delay_seconds").eq("user_id", userId).maybeSingle();
  const minD = cfg?.min_delay_seconds ?? 45;
  const maxD = cfg?.max_delay_seconds ?? 180;
  function gauss(): number {
    const mu = (minD + maxD) / 2, sigma = (maxD - minD) / 4;
    const u1 = Math.random() || 1e-9, u2 = Math.random() || 1e-9;
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return Math.max(minD, Math.min(maxD * 1.5, mu + sigma * z)) * 1000;
  }
  let cursor = Date.now();
  const rows = novos.map((l: any) => {
    cursor += gauss();
    return {
    user_id: userId,
    source: "leads",
    source_id: l.id,
    nome_empresa: l.nome_empresa,
    telefone: l.telefone,
    mensagem,
    status: "pending",
    scheduled_at: new Date(cursor).toISOString(),
  };});

  if (rows.length) {
    const { error: insErr } = await admin.from("dispatch_queue").insert(rows);
    if (insErr) return json({ error: insErr.message }, 500);
  }

  return json({
    ok: true,
    elegiveis: leads?.length ?? 0,
    ja_na_fila: existentes.size,
    enfileirados: rows.length,
    mensagem,
  });
});
