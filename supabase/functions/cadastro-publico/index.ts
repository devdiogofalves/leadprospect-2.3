// cadastro-publico — cadastro de novos clientes sem login prévio.
// Fluxo: formulário (nome, e-mail, WhatsApp) → convite por e-mail (GoTrue define a senha)
// → conta criada como PAUSADA → aviso de "cliente novo" no grupo de WhatsApp.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const SITE = "https://prospecta.contatte.com.br";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    const nome = String(body.nome ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const telefone = String(body.telefone ?? "").replace(/\D/g, "");

    if (nome.length < 3) return json({ error: "Informe seu nome completo." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "E-mail inválido." }, 400);
    let fone = telefone;
    if (fone.length === 10 || fone.length === 11) fone = "55" + fone;
    if (fone.length < 12 || fone.length > 13 || !fone.startsWith("55")) {
      return json({ error: "Informe um WhatsApp válido com DDD." }, 400);
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // 1) Convite: o GoTrue envia o e-mail de boas-vindas com link para definir a senha.
    const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: nome, telefone: fone, plano: "free", account_active: false, origem: "cadastro_publico" },
      redirectTo: `${SITE}/reset-password`,
    });
    if (inviteErr) {
      if (/already been registered/i.test(inviteErr.message)) {
        return json({ ok: false, error: "Este e-mail já possui uma conta. Use 'Esqueci minha senha' na tela de login." });
      }
      return json({ error: inviteErr.message }, 500);
    }
    const uid = invited.user!.id;

    // 2) Conta nasce PAUSADA — ninguém dispara até o admin revisar.
    await admin.from("dispatch_settings").upsert(
      { user_id: uid, paused: true, min_delay_seconds: 600, max_delay_seconds: 1800, daily_limit: 50 },
      { onConflict: "user_id" },
    );
    await admin.from("client_subscriptions").upsert(
      { user_id: uid, plan: "free", status: "paused", chips_limit: 1, dispatches_daily_limit: 10 },
      { onConflict: "user_id" },
    );
    await admin.from("company_branding").upsert(
      { user_id: uid, company_name: nome, agent_name: "ZIA" },
      { onConflict: "user_id" },
    );

    // 3) Avisa o time no grupo de WhatsApp (usa o grupo de handoff do admin, se houver).
    try {
      const { data: cfg } = await admin.from("dispatch_settings")
        .select("handoff_group_jid").eq("user_id", "114085b0-0359-4523-ade3-012b072af561").maybeSingle();
      const grupo = cfg?.handoff_group_jid;
      const evUrl = (Deno.env.get("EVOLUTION_API_URL") ?? "").replace(/\/$/, "");
      const evKey = Deno.env.get("EVOLUTION_API_KEY") ?? "";
      if (grupo && evUrl && evKey) {
        const texto =
          `🆕 *NOVO CLIENTE CADASTRADO*\n\n` +
          `Nome: ${nome}\nE-mail: ${email}\nWhatsApp: +${fone}\n\n` +
          `Conta criada como *PAUSADA*. Revisar e liberar quando fizer sentido.`;
        await fetch(`${evUrl}/message/sendText/chip1admin`, {
          method: "POST",
          headers: { apikey: evKey, "Content-Type": "application/json" },
          body: JSON.stringify({ number: grupo, text: texto }),
        }).catch(() => {});
      }
    } catch (_) { /* notificação é best-effort */ }

    return json({ ok: true, message: "Cadastro recebido! Enviamos um e-mail para você definir sua senha." });
  } catch (e: any) {
    return json({ error: String(e?.message ?? e) }, 500);
  }
});
