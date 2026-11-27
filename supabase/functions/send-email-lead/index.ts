// Envio de e-mail para leads via SMTP configurado em public.smtp_config.
// Body: { to, subject, html, lead_id?, user_id? }
// Uso: disparos de campanha por e-mail (sem depender de conta Unipile).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import nodemailer from "npm:nodemailer@6.9.16";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: any, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
  const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, SR);
  let userId: string | null = null;
  if (auth === `Bearer ${SR}`) {
    userId = new URL(req.url).searchParams.get("user_id") ?? null;
  } else {
    const uc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: { user } } = await uc.auth.getUser();
    userId = user?.id ?? null;
  }
  if (!userId) return json({ error: "user_id obrigatório" }, 400);

  const body = await req.json().catch(() => ({}));
  const to = String(body.to ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ error: "e-mail inválido" }, 400);

  const { data: cfg } = await admin.from("smtp_config").select("*").eq("id", 1).maybeSingle();
  if (!cfg?.password) return json({ error: "SMTP não configurado" }, 400);

  const port = Number(cfg.port ?? 587);
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port,
    secure: port === 465,
    auth: { user: cfg.username, pass: cfg.password },
    tls: { rejectUnauthorized: false },
  });

  try {
    await transporter.sendMail({
      from: `"${cfg.sender_name || "LeadsProspect"}" <${cfg.from_email || cfg.username}>`,
      to,
      subject: String(body.subject ?? "Contato LeadsProspect"),
      html: String(body.html ?? String(body.text ?? "")).slice(0, 200000),
      text: body.text ? String(body.text) : undefined,
    });
    if (body.lead_id) {
      await admin.from("leads").update({
        email_enviado: true,
        data_envio_email: new Date().toISOString(),
      }).eq("id", body.lead_id).eq("user_id", userId);
    }
    return json({ ok: true, to });
  } catch (e: any) {
    return json({ error: String(e?.message ?? e) }, 502);
  }
});
