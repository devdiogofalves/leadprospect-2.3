// Enriquecimento de um lead: CNPJ + sócios (Receita) + e-mail/telefones
// (DadosBooster) + confirmação de WhatsApp (Evolution API).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { consultarCnpj, buscarCnpjPorNome } from "../_shared/cnpj.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(d: any, s = 200) {
  return new Response(JSON.stringify(d), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

const EVO = (Deno.env.get("EVOLUTION_API_URL") ?? "http://evolution-api:8080").replace(/\/+$/, "");
const EVO_KEY = Deno.env.get("EVOLUTION_API_KEY") ?? "";
const DADOSBOOSTER_URL = (Deno.env.get("DADOSBOOSTER_URL") ?? "https://dadosbooster.lovable.app").replace(/\/+$/, "");

function pick(row: any, keys: string[]): string | null {
  for (const k of keys) {
    const v = row?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
  }
  return null;
}

// --- 1) CNPJ + sócios (Receita) -------------------------------------------------
async function fetchCnpj(cnpj: string) {
  const info = await consultarCnpj(String(cnpj));
  if (!info) throw new Error("CNPJ sem dados em todas as fontes");
  return {
    cnpj: info.cnpj,
    razao_social: info.razao_social,
    nome_fantasia: info.nome_fantasia,
    porte: info.porte,
    natureza_juridica: info.natureza_juridica,
    socios: info.socios,
    situacao: "",
    atividade_principal: info.atividade_principal,
    endereco: "",
    telefone: info.telefone,
    email: info.email,
  };
}

// --- 2) DadosBooster: e-mail / telefones ---------------------------------------
async function fetchDados4u(digits: string) {
  const qs = new URLSearchParams({ type: "cnpj", valor: digits });
  const r = await fetch(`${DADOSBOOSTER_URL}/api/search?${qs.toString()}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(30000),
  });
  const txt = await r.text();
  let envelope: any = {};
  try { envelope = txt ? JSON.parse(txt) : {}; } catch { envelope = { message: txt }; }
  const rows: any[] = Array.isArray(envelope?.data) ? envelope.data : (envelope?.data && typeof envelope.data === "object") ? [envelope.data] : [];
  const row = rows[0] ?? {};
  const email = pick(row, ["EMAIL_RECEITA", "EMAIL", "EMAIL_PRINCIPAL", "EMAILS"]);
  const tel = pick(row, ["TELEFONE", "CELULAR", "TELEFONE_CELULAR", "TELEFONE_FIXO"]);
  return { email, telefone: tel };
}

// --- 3) Confirmação de WhatsApp (Evolution) ------------------------------------
async function checkWhatsApp(instance: string, phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return { exists: null, error: "número inválido" };
  try {
    const r = await fetch(`${EVO}/chat/whatsappNumbers/${instance}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: EVO_KEY },
      body: JSON.stringify({ numbers: [digits.startsWith("55") ? digits : `55${digits}`] }),
      signal: AbortSignal.timeout(15000),
    });
    const out = await r.json();
    const item = Array.isArray(out) ? out[0] : null;
    return { exists: !!item?.exists, jid: item?.jid ?? null };
  } catch (e: any) {
    return { exists: null, error: String(e?.message ?? e) };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  // Aceita token de usuário OU service role com ?user_id= (uso admin)
  const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const isService = authHeader === `Bearer ${SR}`;
  let effectiveUserId: string | null = null;
  if (isService) {
    effectiveUserId = new URL(req.url).searchParams.get("user_id");
    if (!effectiveUserId) return json({ error: "user_id obrigatório" }, 400);
  } else {
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Unauthorized" }, 401);
    effectiveUserId = user.id;
  }

  let body: any = {};
  try { body = await req.json(); } catch { body = {}; }
  const leadId: string | null = body.lead_id ?? body.leadId ?? null;
  let cnpj: string | null = body.cnpj ?? null;
  const nomeEmpresa: string | null = body.empresa ?? body.nome ?? lead?.nome_empresa ?? null;
  if (!cnpj && nomeEmpresa) {
    const achado = await buscarCnpjPorNome(nomeEmpresa);
    if (achado?.cnpj) cnpj = achado.cnpj.replace(/\D/g, "");
  }
  const phoneInput: string | null = body.telefone ?? null;

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Lead de origem (para completar o que faltar)
  let lead: any = null;
  if (leadId) {
    const { data } = await admin.from("leads").select("*").eq("id", leadId).eq("user_id", effectiveUserId).maybeSingle();
    lead = data;
  }
  if (!cnpj) cnpj = lead?.cnpj ?? null;
  const phone = phoneInput ?? lead?.telefone ?? null;

  if (!cnpj && !phone) return json({ error: "Informe o CNPJ ou o telefone do lead." }, 400);

  const out: any = { cnpj: null, socios: null, email: null, telefone: phone, whatsapp: null };

  // 1) CNPJ + sócios
  if (cnpj) {
    try {
      const c = await fetchCnpj(String(cnpj));
      out.cnpj = c;
      out.socios = c.socios;
      out.email = c.email;
      if (!out.telefone) out.telefone = c.telefone;
    } catch (e: any) {
      out.cnpj_error = String(e?.message ?? e);
    }
  }

  // 2) E-mail / telefones (DadosBooster)
  if (cnpj && !out.email) {
    try {
      const d = await fetchDados4u(String(cnpj).replace(/\D/g, ""));
      out.email = out.email ?? d.email;
      out.telefone = out.telefone ?? d.telefone;
      out.dados4u = d;
    } catch (e: any) {
      out.dados4u_error = String(e?.message ?? e);
    }
  }

  // 3) Confirmação de WhatsApp
  if (out.telefone) {
    const { data: inst } = await admin.from("evolution_config").select("instance_id").eq("user_id", effectiveUserId).maybeSingle();
    const instance = inst?.instance_id ?? "chip1886";
    out.whatsapp = await checkWhatsApp(instance, out.telefone);
    out.whatsapp_instance = instance;
  }

  // 4) Persistir
  if (leadId) {
    const updLead: any = {};
    if (out.cnpj) Object.assign(updLead, {
      cnpj: out.cnpj.cnpj,
      razao_social: out.cnpj.razao_social,
      porte: out.cnpj.porte,
      natureza_juridica: out.cnpj.natureza_juridica,
      socios: out.cnpj.socios,
      cnpj_validado: true,
    });
    if (out.whatsapp?.exists !== null && out.whatsapp?.exists !== undefined) {
      updLead.whatsapp_ok = !!out.whatsapp.exists;
      updLead.whatsapp_checked_at = new Date().toISOString();
    }
    if (Object.keys(updLead).length) {
      await admin.from("leads").update(updLead).eq("id", leadId).eq("user_id", effectiveUserId);
    }
  }

  // 5) Apenas dados da empresa existente (leads) — sem linhas auxiliares.
  const updFinal: any = {};
  if (out.email !== undefined && out.email !== null) updFinal.email = out.email;
  if (out.telefone) updFinal.telefone = out.telefone;
  if (leadId && Object.keys(updFinal).length) {
    await admin.from("leads").update(updFinal).eq("id", leadId).eq("user_id", effectiveUserId);
  }

  return json({ success: true, data: out });
});
