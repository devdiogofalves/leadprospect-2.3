// Fonte de dados de CNPJ com precedência:
//   1) CNPJ API Lite (container local — base completa da Receita, gratuita)
//   2) OpenCNPJ (api.opencnpj.org — gratuita, sem token)
//   3) publica.cnpj.ws (fallback)
//
// Tudo real: nenhum campo é inventado. Se nenhuma fonte responder, retorna null.

const LOCAL = (Deno.env.get("CNPJ_API_URL") ?? "http://172.18.0.1:8099").replace(/\/+$/, "");
const OPENCNPJ = (Deno.env.get("OPENCNPJ_URL") ?? "https://api.opencnpj.org").replace(/\/+$/, "");

export interface CnpjInfo {
  cnpj: string;
  razao_social: string;
  nome_fantasia: string;
  porte: string;
  natureza_juridica: string;
  socios: string;
  atividade_principal: string;
  email: string | null;
  telefone: string | null;
  fonte: string;
}

function norm(p: any) {
  return {
    cnpj: p.cnpj ?? "",
    razao_social: String(p.razao_social ?? ""),
    nome_fantasia: String(p.nome_fantasia ?? ""),
    porte: String(p.porte ?? ""),
    natureza_juridica: String(p.natureza_juridica ?? ""),
    socios: String(p.socios ?? ""),
    atividade_principal: String(p.atividade_principal ?? ""),
    email: p.email ?? null,
    telefone: p.telefone ?? null,
    fonte: String(p.fonte ?? ""),
  } as CnpjInfo;
}

// --- 1) CNPJ API Lite (local) -------------------------------------------------
async function fromLocal(digits: string): Promise<CnpjInfo | null> {
  try {
    const r = await fetch(`${LOCAL}/api/cnpj/${digits}`, { signal: AbortSignal.timeout(45000) });
    if (!r.ok) return null;
    const d = await r.json();
    const emp = d.empresa ?? {};
    const est = d.estabelecimento ?? {};
    const qsa: any[] = Array.isArray(d.socios) ? d.socios : [];
    const socios = qsa
      .map((s) => `${s.nome_do_socio ?? s.nome_socio ?? ""} (${s.qualificacao_do_socio_descricao ?? s.qualificacao_do_socio ?? ""})`.trim())
      .filter(Boolean)
      .join("; ");
    const tel = est.ddd1 && est.telefone1 ? `(${est.ddd1}) ${est.telefone1}` : null;
    const cnae = String(est.cnae_fiscal_principal ?? "");
    return norm({
      cnpj: digits,
      razao_social: emp.razao_social ?? "",
      nome_fantasia: est.nome_fantasia ?? "",
      porte: emp.porte_da_empresa ?? "",
      natureza_juridica: emp.natureza_juridica_descricao ?? emp.natureza_juridica ?? "",
      socios,
      atividade_principal: cnae,
      email: est.correio_eletronico ?? null,
      telefone: tel,
      fonte: "cnpj-api-lite",
    });
  } catch { return null; }
}

// --- 2) OpenCNPJ --------------------------------------------------------------
async function fromOpen(digits: string): Promise<CnpjInfo | null> {
  try {
    const r = await fetch(`${OPENCNPJ}/${digits}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const d = await r.json();
    const qsa: any[] = Array.isArray(d.QSA) ? d.QSA : [];
    const socios = qsa
      .map((s: any) => `${s.nome_socio ?? ""} (${s.qualificacao_socio ?? ""})`.trim())
      .filter(Boolean)
      .join("; ");
    const tels: any[] = Array.isArray(d.telefones) ? d.telefones : [];
    const tel = tels.length && !tels[0].is_fax ? `(${tels[0].ddd}) ${tels[0].numero}` : null;
    return norm({
      cnpj: digits,
      razao_social: d.razao_social ?? "",
      nome_fantasia: d.nome_fantasia ?? "",
      porte: d.porte_empresa ?? "",
      natureza_juridica: d.natureza_juridica ?? "",
      socios,
      atividade_principal: d.cnaes?.find((c: any) => c.is_principal)?.descricao ?? "",
      email: d.email ?? null,
      telefone: tel,
      fonte: "opencnpj",
    });
  } catch { return null; }
}

// --- 3) publica.cnpj.ws -------------------------------------------------------
async function fromWs(digits: string): Promise<CnpjInfo | null> {
  try {
    const r = await fetch(`https://publica.cnpj.ws/cnpj/${digits}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const d = await r.json();
    const est = d.estabelecimento ?? {};
    const socios = (d.socios ?? [])
      .map((s: any) => `${s.nome ?? ""} (${s.qualificacao_socio?.descricao ?? ""})`.trim())
      .filter(Boolean)
      .join("; ");
    return norm({
      cnpj: digits,
      razao_social: d.razao_social ?? "",
      nome_fantasia: est.nome_fantasia ?? "",
      porte: d.porte?.descricao ?? "",
      natureza_juridica: d.natureza_juridica?.descricao ?? "",
      socios,
      atividade_principal: est.atividade_principal?.descricao ?? "",
      email: est.email ?? null,
      telefone: est.ddd1 && est.telefone1 ? `(${est.ddd1}) ${est.telefone1}` : null,
      fonte: "cnpj.ws",
    });
  } catch { return null; }
}

export async function consultarCnpj(digitsRaw: string): Promise<CnpjInfo | null> {
  const digits = String(digitsRaw ?? "").replace(/\D/g, "");
  if (digits.length !== 14) return null;
  return (await fromLocal(digits)) ?? (await fromOpen(digits)) ?? (await fromWs(digits));
}

// --- Busca de CNPJ pelo nome (somente o container local tem FTS completa) -----
const STOP = new Set([
  "de", "da", "do", "das", "dos", "e", "em", "no", "na", "nos", "nas", "com", "a", "o",
  "as", "os", "para", "por", "ltda", "me", "epp", "eireli", "eiireli", "sa", "s.a", "centro",
]);

function normTxt(s: string): string {
  return String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function variacoes(nome: string): string[] {
  const n = normTxt(nome);
  const toks = n.split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
  const out = [nome.trim()];
  for (const k of [2, 3]) {
    if (toks.length >= k) out.push(toks.slice(0, k).join(" "));
  }
  return [...new Set(out)].slice(0, 3);
}

export async function buscarCnpjPorNome(
  nome: string,
  uf = "",
  municipio = ""
): Promise<{ cnpj: string; razao_social: string; nome_fantasia: string } | null> {
  const n = normTxt(nome);
  const score = (x: any, key: string) => {
    const rz = normTxt(x.razao_social);
    const nf = normTxt(x.nome_fantasia);
    const hay = normTxt([x.razao_social, x.nome_fantasia, x.municipio].join(" "));
    const keys = normTxt(key).split(/\s+/).filter((w) => w.length > 2);
    if (!keys.length) return -1;
    let s = keys.filter((t) => hay.includes(t)).length;
    // Bônus por coincidência no INÍCIO do nome/razão social (evita "METAQSMS" para "QSM")
    if (rz.startsWith(keys[0]) || nf.startsWith(keys[0])) s += 4;
    else if ((rz + " " + nf).includes(" " + keys[0])) s += 1;
    if (x.situacao_cadastral === "Ativa") s += 1;
    if (String(x.uf ?? "") === uf.toUpperCase()) s += 2;
    return s;
  };

  for (const cand of variacoes(nome)) {
    const tentativas: Array<[string, string]> = uf ? [["", ""], [uf, ""]] : [["", ""]];
    for (const [ufT] of tentativas) {
      try {
        const qs = new URLSearchParams({ nome: cand, page_size: "30", order_by: "razao_social" });
        if (ufT) qs.set("uf", ufT);
        const r = await fetch(`${LOCAL}/api/search?${qs.toString()}`, {
          headers: { "X-Internal-Token": Deno.env.get("CNPJ_INTERNAL_TOKEN") ?? "" },
          signal: AbortSignal.timeout(45000),
        });
        if (!r.ok) continue;
        const d = await r.json();
        const results: any[] = Array.isArray(d.results) ? d.results : [];
        if (!results.length) continue;
        const scored = results.map((x) => ({ x, s: score(x, cand) })).filter((r) => r.s >= 0);
        if (!scored.length) continue;
        scored.sort((a, b) => b.s - a.s);
        const best = scored[0].x;
        return { cnpj: best.cnpj, razao_social: best.razao_social, nome_fantasia: best.nome_fantasia };
      } catch { /* próxima tentativa */ }
    }
  }
  return null;
}
