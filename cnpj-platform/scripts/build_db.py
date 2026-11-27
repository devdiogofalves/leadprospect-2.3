#!/usr/bin/env python3
"""Gera o banco SQLite do cnpj-api-lite a partir do dataset consolidado
(NDJSON por prefixo) publicado em https://file.opencnpj.org/releases/receita/data.zip

Uso:  python3 scripts/build_db.py /opt/cnpj-api/receita.zip
"""
import json
import os
import sqlite3
import sys
import time
import zipfile

ZIP_PATH = sys.argv[1] if len(sys.argv) > 1 else "/opt/cnpj-api/receita.zip"
DB_PATH = sys.argv[2] if len(sys.argv) > 2 else "/opt/cnpj-api/data/cnpj.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS empresas (
    cnpj_basico TEXT PRIMARY KEY,
    razao_social TEXT, natureza_juridica TEXT, qualificacao_do_responsavel TEXT,
    capital_social TEXT, porte_da_empresa TEXT, ente_federativo_responsavel TEXT
);
CREATE TABLE IF NOT EXISTS estabelecimentos (
    cnpj_basico TEXT, cnpj_ordem TEXT, cnpj_dv TEXT, identificador_matriz_filial TEXT,
    nome_fantasia TEXT, situacao_cadastral TEXT, data_situacao_cadastral TEXT,
    motivo_situacao_cadastral TEXT, nome_da_cidade_no_exterior TEXT, pais TEXT,
    data_de_inicio_da_atividade TEXT, cnae_fiscal_principal TEXT, cnae_fiscal_secundaria TEXT,
    tipo_de_logradouro TEXT, logradouro TEXT, numero TEXT, complemento TEXT, bairro TEXT,
    cep TEXT, uf TEXT, municipio TEXT, ddd1 TEXT, telefone1 TEXT, ddd2 TEXT, telefone2 TEXT,
    ddd_do_fax TEXT, fax TEXT, correio_eletronico TEXT, situacao_especial TEXT,
    data_da_situacao_especial TEXT,
    PRIMARY KEY (cnpj_basico, cnpj_ordem, cnpj_dv)
);
CREATE TABLE IF NOT EXISTS socios (
    cnpj_basico TEXT, identificador_de_socio TEXT, nome_do_socio TEXT,
    cnpj_ou_cpf_do_socio TEXT, qualificacao_do_socio TEXT, data_de_entrada_sociedade TEXT,
    pais TEXT, representante_legal TEXT, nome_do_representante TEXT,
    qualificacao_do_representante_legal TEXT, faixa_etaria TEXT
);
CREATE TABLE IF NOT EXISTS simples (
    cnpj_basico TEXT PRIMARY KEY, opcao_pelo_simples TEXT, data_opcao_simples TEXT,
    data_exclusao_simples TEXT, opcao_pelo_mei TEXT, data_opcao_mei TEXT, data_exclusao_mei TEXT
);
CREATE TABLE IF NOT EXISTS motivos (codigo_motivo TEXT PRIMARY KEY, descricao_motivo TEXT);
CREATE TABLE IF NOT EXISTS municipios (codigo_municipio TEXT PRIMARY KEY, nome_municipio TEXT);
CREATE TABLE IF NOT EXISTS natureza (codigo_natureza_juridica TEXT PRIMARY KEY, descricao_natureza_juridica TEXT);
CREATE TABLE IF NOT EXISTS qualificacoes (codigo_qualificacao TEXT PRIMARY KEY, descricao_qualificacao TEXT);
CREATE TABLE IF NOT EXISTS paises (codigo_pais TEXT PRIMARY KEY, nome_pais TEXT);
CREATE TABLE IF NOT EXISTS cnaes (codigo TEXT PRIMARY KEY, descricao TEXT);
CREATE INDEX IF NOT EXISTS idx_est_cnpj ON estabelecimentos(cnpj_basico);
CREATE INDEX IF NOT EXISTS idx_est_uf ON estabelecimentos(uf);
CREATE INDEX IF NOT EXISTS idx_est_sit ON estabelecimentos(situacao_cadastral);
CREATE INDEX IF NOT EXISTS idx_est_cnae ON estabelecimentos(cnae_fiscal_principal);
CREATE INDEX IF NOT EXISTS idx_est_mun ON estabelecimentos(municipio);
CREATE INDEX IF NOT EXISTS idx_est_matriz ON estabelecimentos(cnpj_basico, identificador_matriz_filial);
CREATE INDEX IF NOT EXISTS idx_soc_cnpj ON socios(cnpj_basico);
"""

BATCH = 40000


def s(v):
    if v is None:
        return None
    if isinstance(v, float) and v != v:
        return None
    t = str(v).strip()
    return t if t else None


def main():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)
    con = sqlite3.connect(DB_PATH)
    con.execute("PRAGMA journal_mode=OFF")
    con.execute("PRAGMA synchronous=OFF")
    con.execute("PRAGMA cache_size=-2000000")
    con.execute("PRAGMA temp_store=MEMORY")
    con.executescript(SCHEMA)

    empresas, estabs, socios, simples = [], [], [], []
    lk_motivos, lk_mun, lk_nat, lk_qual, lk_pais, lk_cnae = {}, {}, {}, {}, {}, {}
    n = 0
    t0 = time.time()

    def flush():
        con.executemany("INSERT OR REPLACE INTO empresas VALUES (?,?,?,?,?,?,?)", empresas)
        con.executemany("""INSERT OR REPLACE INTO estabelecimentos
            (cnpj_basico,cnpj_ordem,cnpj_dv,identificador_matriz_filial,nome_fantasia,situacao_cadastral,
             data_situacao_cadastral,motivo_situacao_cadastral,nome_da_cidade_no_exterior,pais,
             data_de_inicio_da_atividade,cnae_fiscal_principal,cnae_fiscal_secundaria,tipo_de_logradouro,
             logradouro,numero,complemento,bairro,cep,uf,municipio,ddd1,telefone1,ddd2,telefone2,
             ddd_do_fax,fax,correio_eletronico,situacao_especial,data_da_situacao_especial)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", estabs)
        con.executemany("INSERT OR REPLACE INTO socios VALUES (?,?,?,?,?,?,?,?,?,?,?)", socios)
        con.executemany("INSERT OR REPLACE INTO simples VALUES (?,?,?,?,?,?,?)", simples)
        con.executemany("INSERT OR REPLACE INTO motivos VALUES (?,?)", list(lk_motivos.items()))
        con.executemany("INSERT OR REPLACE INTO municipios VALUES (?,?)", list(lk_mun.items()))
        con.executemany("INSERT OR REPLACE INTO natureza VALUES (?,?)", list(lk_nat.items()))
        con.executemany("INSERT OR REPLACE INTO qualificacoes VALUES (?,?)", list(lk_qual.items()))
        con.executemany("INSERT OR REPLACE INTO paises VALUES (?,?)", list(lk_pais.items()))
        con.executemany("INSERT OR REPLACE INTO cnaes VALUES (?,?)", list(lk_cnae.items()))
        con.commit()
        empresas.clear(); estabs.clear(); socios.clear(); simples.clear()

    z = zipfile.ZipFile(ZIP_PATH)
    shards = sorted(x for x in z.namelist() if x.endswith(".ndjson"))
    for si, shard in enumerate(shards):
        with z.open(shard) as f:
            for raw in f:
                try:
                    d = json.loads(raw)
                except Exception:
                    continue
                n += 1
                cnpj = (d.get("cnpj") or "").strip()
                if len(cnpj) != 14:
                    continue
                basico, ordem, dv = cnpj[:8], cnpj[8:12], cnpj[12:14]
                mf = d.get("matriz_filial") or ""
                matriz = "1" if mf.lower().startswith("matriz") else ("2" if mf else None)

                qr = d.get("qualificacao_responsavel") or {}
                empresas.append((basico, s(d.get("razao_social")), s(d.get("codigo_natureza_juridica")),
                                 s(qr.get("codigo")), s(d.get("capital_social")), s(d.get("porte_empresa")),
                                 s(d.get("ente_federativo"))))

                mot = d.get("motivo_situacao_cadastral") or {}
                tels = d.get("telefones") or []
                t1 = tels[0] if len(tels) > 0 else {}
                t2 = tels[1] if len(tels) > 1 else {}
                fx = next((t for t in tels if t.get("is_fax")), {})
                secs = ",".join(x for x in (d.get("cnaes_secundarios") or []) if x)
                estabs.append((
                    basico, ordem, dv, matriz, s(d.get("nome_fantasia")), s(d.get("situacao_cadastral")),
                    s(d.get("data_situacao_cadastral")), s(mot.get("codigo")), s(d.get("nome_cidade_no_exterior")),
                    s((d.get("pais") or {}).get("codigo")), s(d.get("data_inicio_atividade")),
                    s(d.get("cnae_principal")), secs, s(d.get("tipo_logradouro")), s(d.get("logradouro")),
                    s(d.get("numero")), s(d.get("complemento")), s(d.get("bairro")), s(d.get("cep")),
                    s(d.get("uf")), s(d.get("codigo_municipio")), s(t1.get("ddd")), s(t1.get("numero")),
                    s(t2.get("ddd")), s(t2.get("numero")), s(fx.get("ddd")), s(fx.get("numero")),
                    s(d.get("email")), s(d.get("situacao_especial")), s(d.get("data_situacao_especial")),
                ))
                if mot.get("codigo") and mot.get("descricao"):
                    lk_motivos[mot["codigo"]] = mot["descricao"]
                if d.get("codigo_municipio") and d.get("municipio"):
                    lk_mun[d["codigo_municipio"]] = d["municipio"]
                if d.get("codigo_natureza_juridica") and d.get("natureza_juridica"):
                    lk_nat[d["codigo_natureza_juridica"]] = d["natureza_juridica"]
                for c in d.get("cnaes") or []:
                    if c.get("codigo") and c.get("descricao"):
                        lk_cnae[c["codigo"]] = c["descricao"]
                for q in d.get("QSA") or []:
                    qd = q.get("qualificacao_socio")
                    if qd:
                        lk_qual[qd] = qd
                    socios.append((
                        basico, s(q.get("identificador_socio")), s(q.get("nome_socio")),
                        s(q.get("cnpj_cpf_socio")), s(qd), s(q.get("data_entrada_sociedade")),
                        s((q.get("pais") or {}).get("descricao")), s(q.get("representante_legal")),
                        s(q.get("nome_representante")),
                        s((q.get("qualificacao_representante") or {}).get("codigo")),
                        s(q.get("faixa_etaria")),
                    ))
                simples.append((basico, s(d.get("opcao_simples")), s(d.get("data_opcao_simples")),
                                s(d.get("data_exclusao_simples")), s(d.get("opcao_mei")),
                                s(d.get("data_opcao_mei")), s(d.get("data_exclusao_mei"))))
                if len(empresas) >= BATCH:
                    flush()
        print(f"[{si+1}/{len(shards)}] {shard} — {n} regs — {time.time()-t0:.0f}s", flush=True)

    flush()
    # Qualificações comuns (código -> descrição) para o caso de vir só a descrição
    comuns = ["Sócio-Administrador", "Administrador", "Diretor", "Presidente", "Sócio",
              "Sócio-Gerente", "Gerente", "Procurador", "Conselheiro de Administração",
              "Sócio Capitalista", "Sócio Comanditado", "Sócio Comanditário", "Título",
              "Sócio Pessoa Física", "Sócio Pessoa Jurídica", "Autônomo"]
    for q in comuns:
        con.execute("INSERT OR IGNORE INTO qualificacoes VALUES (?,?)", (q, q))

    print("Criando FTS5...", flush=True)
    con.execute("CREATE VIRTUAL TABLE nomes_fts USING fts5(cnpj_basico UNINDEXED, texto, tokenize='unicode61 remove_diacritics 1')")
    con.execute("""INSERT INTO nomes_fts(cnpj_basico, texto)
                   SELECT e.cnpj_basico, COALESCE(e.razao_social,'') || ' ' || COALESCE((
                       SELECT GROUP_CONCAT(DISTINCT est2.nome_fantasia) FROM estabelecimentos est2
                       WHERE est2.cnpj_basico = e.cnpj_basico AND TRIM(COALESCE(est2.nome_fantasia,'')) != ''), '')
                   FROM empresas e""")
    con.execute("CREATE VIRTUAL TABLE socios_fts USING fts5(cnpj_basico UNINDEXED, texto, tokenize='unicode61 remove_diacritics 1')")
    con.execute("""INSERT INTO socios_fts(cnpj_basico, texto)
                   SELECT cnpj_basico, GROUP_CONCAT(DISTINCT nome_do_socio) FROM socios
                   WHERE nome_do_socio IS NOT NULL AND TRIM(nome_do_socio) != '' GROUP BY cnpj_basico""")
    con.commit()
    con.execute("ANALYZE")
    con.close()
    print(f"PRONTO: {n} registros em {time.time()-t0:.0f}s -> {DB_PATH}", flush=True)


if __name__ == "__main__":
    main()
