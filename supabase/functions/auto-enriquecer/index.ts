// Auto-enriquecimento completo:
//   1) descobre o CNPJ pelo nome da empresa (CNPJ API Lite / FTS local) — se NÃO achar, deixa em branco
//   2) CNPJ + sócios + e-mail + telefone (CNPJ API Lite → OpenCNPJ → cnpj.ws)
//   3) complemento de e-mail/telefone (DadosBooster)
//   4) confirmação de WhatsApp (Evolution)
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

function gi(row: any, keys: string[]): string | null {
  for (const k of keys) {
    const v = row?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
  }
  return null;
}

function extractUF(endereco: string): string {
  if (!endereco) return "";
  const ufMap: Record<string, string> = {
    acre: "AC", alagoas: "AL", amapa: "AP", amazonas: "AM", bahia: "BA", ceara: "CE",
    "distrito federal": "DF", "espirito santo": "ES", goias: "GO", maranhao: "MA",
    "mato grosso": "MT", "mato grosso do sul": "MS", "minas gerais": "MG", para: "PA",
    paraiba: "PB", parana: "PR", pernambuco: "PE", piaui: "PI", "rio de janeiro": "RJ",
    "rio grande do norte": "RN", "rio grande do sul": "RS", rondonia: "RO", roraima: "RR",
    "santa catarina": "SC", "sao paulo": "SP", sergipe: "SE", tocantins: "TO",
  };
  const validUFs = Object.values(ufMap);
  const abbrev = (endereco.match(/\b([A-Z]{2})\b/g) || []).filter((m) => validUFs.includes(m));
  if (abbrev.length) return abbrev[0];
  const norm = endereco.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (const [name, uf] of Object.entries(ufMap)) if (norm.includes(name)) return uf;
  return "";
}

async function fetchDados4u(digits: string): Promise<{ email: string | null; telefone: string | null }> {
  try {
    const qs = new URLSearchParams({ type: "cnpj", valor: digits });
    const r = await fetch(`${DADOSBOOSTER_URL}/api/search?${qs.toString()}`, {
      headers: { Accept: "application/json" }, signal: AbortSignal.timeout(30000),
    });
    const txt = await r.text();
    let envelope: any = {};
    try { envelope = txt ? JSON.parse(txt) : {}; } catch { envelope = {}; }
    const rows: any[] = Array.isArray(envelope?.data) ? envelope.data : (envelope?.data && typeof envelope.data === "object") ? [envelope.data] : [];
    const row = rows[0] ?? {};
    const email = gi(row, ["EMAIL", "EMAIL_RECEITA", "EMAIL_PRINCIPAL", "CORREIO_ELETRONICO"]);
    const celulares: string[] = [];
    for (let n = 1; n <= 5; n++) {
      const c = gi(row, [`CELULAR${n}`]);
      if (c) { const d = c.replace(/\D/g, ""); if (d) celulares.push(d); }
    }
    for (const k of ["TELEFONE", "TELEFONE_CELULAR", "TELEFONE_FIXO", "ddd_telefone_1", "ddd_telefone_2"]) {
      const t = gi(row, [k]);
      if (t && t !== "0") { const d = t.replace(/\D/g, ""); if (d) celulares.push(d); }
    }
    return { email, telefone: celulares[0] ?? null };
  } catch { return { email: null, telefone: null }; }
}

async function checkWhatsApp(instance: string, phone: string): Promise<boolean | null> {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  try {
    const r = await fetch(`${EVO}/chat/whatsappNumbers/${instance}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: EVO_KEY },
      body: JSON.stringify({ numbers: [digits.startsWith("55") ? digits : `55${digits}`] }),
      signal: AbortSignal.timeout(15000),
    });
    const out = await r.json();
    const item = Array.isArray(out) ? out[0] : null;
    return item?.exists ? true : false;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  // Aceita token de usuário OU service role com ?user_id= (chamado pelo admin)
  const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const isService = authHeader === `Bearer ${SR}`;
  let userId = "";
  if (isService) {
    userId = new URL(req.url).searchParams.get("user_id") ?? "";
    if (!userId) return json({ error: "user_id obrigatório" }, 400);
  } else {
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Unauthorized" }, 401);
    userId = user.id;
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: leads, error } = await admin
    .from("leads")
    .select("id, nome_empresa, cnpj, socios, email, telefone, endereco, razao_social, porte, natureza_juridica, whatsapp_ok")
    .eq("user_id", userId)
    .not("nome_empresa", "is", null)
    .is("cnpj", "null")
    .is("cnpj_busca_tentada_em", "null")
    .limit(1);
  if (error) return json({ error: error.message }, 500);

  const results: any[] = [];
  for (const l of leads ?? []) {
    const nome = l.nome_empresa;
    let cnpj = String(l.cnpj ?? "").replace(/\D/g, "");

    // 1) Descobrir o CNPJ pelo nome. Se não achar -> DEIXA EM BRANCO.
    if (!cnpj) {
      const found = await buscarCnpjPorNome(nome, extractUF(l.endereco));
      if (!found?.cnpj || found.cnpj.replace(/\D/g, "").length !== 14) {
        await admin.from("leads").update({ cnpj_busca_tentada_em: new Date().toISOString() }).eq("id", l.id);
        results.push({ id: l.id, nome, skipped: "cnpj_nao_encontrado" });
        continue;
      }
      cnpj = found.cnpj.replace(/\D/g, "");
      await admin.from("leads").update({ cnpj }).eq("id", l.id);
    }

    const rec: any = { id: l.id, nome, cnpj };

    // 2) Dados do CNPJ (fontes reais, em precedência)
    const info = await consultarCnpj(cnpj);
    if (!info) {
      rec.skipped = "cnpj_sem_dados";
      results.push(rec);
      continue;
    }

    await admin.from("leads").update({
      razao_social: info.razao_social || l.razao_social,
      porte: info.porte || l.porte,
      natureza_juridica: info.natureza_juridica || l.natureza_juridica,
      socios: info.socios || l.socios,
      cnpj_validado: true,
    }).eq("id", l.id);
    rec.fonte_cnpj = info.fonte;

    // 3) Complemento DadosBooster
    const d4u = await fetchDados4u(cnpj);
    const email = d4u.email ?? info.email ?? l.email;
    const telefone = d4u.telefone ?? info.telefone ?? l.telefone;

    // 4) WhatsApp
    let whatsapp_ok: boolean | null = null;
    if (telefone) {
      const { data: inst } = await admin.from("evolution_config").select("instance_id").eq("user_id", userId).maybeSingle();
      whatsapp_ok = await checkWhatsApp(inst?.instance_id ?? "chip1886", telefone);
    }

    await admin.from("leads").update({
      email: email ?? l.email,
      whatsapp_ok: whatsapp_ok ?? l.whatsapp_ok,
      whatsapp_checked_at: whatsapp_ok === null ? null : new Date().toISOString(),
    }).eq("id", l.id);

    // Apenas os dados da empresa existente (leads) — nunca cria linha auxiliar.
    const updLead: any = {
      cnpj,
      razao_social: info.razao_social ?? l.razao_social,
      nome_fantasia: info.nome_fantasia ?? null,
      porte: info.porte ?? l.porte,
      natureza_juridica: info.natureza_juridica ?? l.natureza_juridica,
      socios: info.socios ?? l.socios,
      atividade_principal: info.atividade_principal ?? null,
      email: email ?? l.email,
      telefone: telefone ?? l.telefone,
      whatsapp_ok: whatsapp_ok ?? l.whatsapp_ok,
      whatsapp_checked_at: whatsapp_ok === null ? l.whatsapp_checked_at : new Date().toISOString(),
    };
    await admin.from("leads").update(updLead).eq("id", l.id).eq("user_id", userId);

    rec.email = email; rec.telefone = telefone; rec.whatsapp_ok = whatsapp_ok;
    results.push(rec);
  }

  const pulados = results.filter((r) => r.skipped).length;
  return json({ ok: true, total: leads?.length ?? 0, processados: results.length - pulados, pulados, results });
});
