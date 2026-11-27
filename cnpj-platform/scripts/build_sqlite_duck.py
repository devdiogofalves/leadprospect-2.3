#!/usr/bin/env python3
"""Monta o SQLite do cnpj-api-lite direto dos shards NDJSON usando DuckDB
(muito mais rápido que o prepare.py original, que lê os CSVs brutos).

Uso:  python3 scripts/build_sqlite_duck.py
"""
import glob
import os
import sys
import time

import duckdb

SHARDS = os.environ.get("CNPJ_SHARDS", "/opt/cnpj-api/shards")
DB_PATH = os.environ.get("CNPJ_DB", "/opt/cnpj-api/data/cnpj.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS db.empresas (
    cnpj_basico TEXT PRIMARY KEY, razao_social TEXT, natureza_juridica TEXT,
    qualificacao_do_responsavel TEXT, capital_social TEXT, porte_da_empresa TEXT,
    ente_federativo_responsavel TEXT);
CREATE TABLE IF NOT EXISTS db.estabelecimentos (
    cnpj_basico TEXT, cnpj_ordem TEXT, cnpj_dv TEXT, identificador_matriz_filial TEXT,
    nome_fantasia TEXT, situacao_cadastral TEXT, data_situacao_cadastral TEXT,
    motivo_situacao_cadastral TEXT, nome_da_cidade_no_exterior TEXT, pais TEXT,
    data_de_inicio_da_atividade TEXT, cnae_fiscal_principal TEXT, cnae_fiscal_secundaria TEXT,
    tipo_de_logradouro TEXT, logradouro TEXT, numero TEXT, complemento TEXT, bairro TEXT,
    cep TEXT, uf TEXT, municipio TEXT, ddd1 TEXT, telefone1 TEXT, ddd2 TEXT, telefone2 TEXT,
    ddd_do_fax TEXT, fax TEXT, correio_eletronico TEXT, situacao_especial TEXT,
    data_da_situacao_especial TEXT,
    PRIMARY KEY (cnpj_basico, cnpj_ordem, cnpj_dv));
CREATE TABLE IF NOT EXISTS db.socios (
    cnpj_basico TEXT, identificador_de_socio TEXT, nome_do_socio TEXT,
    cnpj_ou_cpf_do_socio TEXT, qualificacao_do_socio TEXT, data_de_entrada_sociedade TEXT,
    pais TEXT, representante_legal TEXT, nome_do_representante TEXT,
    qualificacao_do_representante_legal TEXT, faixa_etaria TEXT);
CREATE TABLE IF NOT EXISTS db.simples (
    cnpj_basico TEXT PRIMARY KEY, opcao_pelo_simples TEXT, data_opcao_simples TEXT,
    data_exclusao_simples TEXT, opcao_pelo_mei TEXT, data_opcao_mei TEXT, data_exclusao_mei TEXT);
CREATE TABLE IF NOT EXISTS db.motivos (codigo_motivo TEXT PRIMARY KEY, descricao_motivo TEXT);
CREATE TABLE IF NOT EXISTS db.municipios (codigo_municipio TEXT PRIMARY KEY, nome_municipio TEXT);
CREATE TABLE IF NOT EXISTS db.natureza (codigo_natureza_juridica TEXT PRIMARY KEY, descricao_natureza_juridica TEXT);
CREATE TABLE IF NOT EXISTS db.qualificacoes (codigo_qualificacao TEXT PRIMARY KEY, descricao_qualificacao TEXT);
CREATE TABLE IF NOT EXISTS db.paises (codigo_pais TEXT PRIMARY KEY, nome_pais TEXT);
CREATE TABLE IF NOT EXISTS db.cnaes (codigo TEXT PRIMARY KEY, descricao TEXT);
"""

INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_est_cnpj ON estabelecimentos(cnpj_basico)",
    "CREATE INDEX IF NOT EXISTS idx_est_uf ON estabelecimentos(uf)",
    "CREATE INDEX IF NOT EXISTS idx_est_sit ON estabelecimentos(situacao_cadastral)",
    "CREATE INDEX IF NOT EXISTS idx_est_cnae ON estabelecimentos(cnae_fiscal_principal)",
    "CREATE INDEX IF NOT EXISTS idx_est_mun ON estabelecimentos(municipio)",
    "CREATE INDEX IF NOT EXISTS idx_est_matriz ON estabelecimentos(cnpj_basico, identificador_matriz_filial)",
    "CREATE INDEX IF NOT EXISTS idx_soc_cnpj ON socios(cnpj_basico)",
]

EMPRESA_SQL = """SELECT cnpj[1:8] AS cnpj_basico, razao_social, codigo_natureza_juridica,
  (qualificacao_responsavel).codigo, capital_social, porte_empresa, ente_federativo FROM read_json(?)"""

ESTAB_SQL = """SELECT cnpj[1:8], cnpj[9:12], cnpj[13:14],
  CASE WHEN lower(matriz_filial) LIKE 'matriz%' THEN '1' ELSE '2' END,
  nome_fantasia, situacao_cadastral, data_situacao_cadastral,
  (motivo_situacao_cadastral).codigo, nome_cidade_exterior, (pais).codigo, data_inicio_atividade,
  cnae_principal, array_to_string(list_transform(cnaes_secundarios, (x, i) -> x::VARCHAR), ','),
  tipo_logradouro, logradouro, numero, complemento, bairro, cep, uf, codigo_municipio,
  (telefones[1]).ddd, (telefones[1]).numero, (telefones[2]).ddd, (telefones[2]).numero,
  NULL, NULL, email, situacao_especial, data_situacao_especial
  FROM read_json(?) WHERE len(cnpj)=14"""

SOCIOS_SQL = """SELECT q.cnpj[1:8], s.identificador_socio, s.nome_socio, s.cnpj_cpf_socio,
  s.qualificacao_socio, s.data_entrada_sociedade, (s.pais).descricao, s.representante_legal,
  s.nome_representante, (s.qualificacao_representante).codigo, s.faixa_etaria
  FROM (SELECT cnpj, unnest(QSA) AS s FROM read_json(?) WHERE len(QSA)>0) q
  WHERE s.nome_socio IS NOT NULL"""

SIMPLES_SQL = """SELECT cnpj[1:8], opcao_simples, data_opcao_simples, data_exclusao_simples,
  opcao_mei, data_opcao_mei, data_exclusao_mei FROM read_json(?)"""

LOOKUP_SQL = {
    "motivos": "SELECT DISTINCT (motivo_situacao_cadastral).codigo, (motivo_situacao_cadastral).descricao FROM read_json(?) WHERE (motivo_situacao_cadastral).codigo IS NOT NULL",
    "municipios": "SELECT DISTINCT codigo_municipio, municipio FROM read_json(?) WHERE codigo_municipio IS NOT NULL",
    "natureza": "SELECT DISTINCT codigo_natureza_juridica, natureza_juridica FROM read_json(?) WHERE codigo_natureza_juridica IS NOT NULL",
    "cnaes": "SELECT DISTINCT c.codigo, c.descricao FROM (SELECT unnest(cnaes) c FROM read_json(?)) t",
}


def main():
    files = sorted(glob.glob(os.path.join(SHARDS, "*.ndjson")))
    if not files:
        sys.exit("Sem shards em " + SHARDS)
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)

    con = duckdb.connect()
    con.execute("PRAGMA threads=8")
    con.execute("SET lambda_syntax='ENABLE_SINGLE_ARROW'")
    con.execute("INSTALL sqlite; LOAD sqlite;")
    con.execute(f"ATTACH '{DB_PATH}' AS db (TYPE SQLITE);")
    for stmt in SCHEMA.split(";"):
        if stmt.strip():
            con.execute(stmt)
    print(f"Banco {DB_PATH} criado. Processando {len(files)} shards...", flush=True)

    t0 = time.time()
    lk_qual = set()
    for i, path in enumerate(files, 1):
        try:
            con.execute(f"INSERT OR IGNORE INTO db.empresas {EMPRESA_SQL}", [path])
            con.execute(f"INSERT OR IGNORE INTO db.estabelecimentos {ESTAB_SQL}", [path])
            con.execute(f"INSERT INTO db.socios {SOCIOS_SQL}", [path])
            con.execute(f"INSERT OR IGNORE INTO db.simples {SIMPLES_SQL}", [path])
            for table, sql in LOOKUP_SQL.items():
                rows = con.execute(sql, [path]).fetchall()
                if rows:
                    con.executemany(f"INSERT OR IGNORE INTO db.{table} VALUES (?,?)", rows)
            # qualificações de sócios
            q = con.execute(
                "SELECT DISTINCT x.qualificacao_socio FROM (SELECT unnest(QSA) AS x FROM read_json(?)) t WHERE x.qualificacao_socio IS NOT NULL",
                [path]).fetchall()
            lk_qual.update(r[0] for r in q)
        except Exception as e:  # noqa: BLE001
            print(f"[erro] {os.path.basename(path)}: {str(e)[:200]}", flush=True)
        if i % 25 == 0 or i == len(files):
            print(f"[{i}/{len(files)}] {time.time()-t0:.0f}s", flush=True)

    for q in lk_qual:
        con.execute("INSERT OR IGNORE INTO db.qualificacoes VALUES (?,?)", [q, q])

    print("Índices...", flush=True)

    con.execute("DETACH db")
    con.close()

    # FTS5 é criado pelo próprio SQLite (o DuckDB não emite CREATE VIRTUAL TABLE)
    import sqlite3
    s = sqlite3.connect(DB_PATH)
    s.execute("PRAGMA journal_mode=OFF"); s.execute("PRAGMA synchronous=OFF")
    for idx in INDEXES:
        s.execute(idx)
    s.commit()
    print("FTS5 nomes...", flush=True)
    s.execute("CREATE VIRTUAL TABLE IF NOT EXISTS nomes_fts USING fts5(cnpj_basico UNINDEXED, texto, tokenize='unicode61 remove_diacritics 1')")
    s.execute("""INSERT INTO nomes_fts(cnpj_basico, texto)
        SELECT e.cnpj_basico, COALESCE(e.razao_social,'') || ' ' || COALESCE((
            SELECT GROUP_CONCAT(DISTINCT est2.nome_fantasia) FROM estabelecimentos est2
            WHERE est2.cnpj_basico = e.cnpj_basico AND TRIM(COALESCE(est2.nome_fantasia,'')) != ''), '')
        FROM empresas e""")
    s.commit()
    print("FTS5 sócios...", flush=True)
    s.execute("CREATE VIRTUAL TABLE IF NOT EXISTS socios_fts USING fts5(cnpj_basico UNINDEXED, texto, tokenize='unicode61 remove_diacritics 1')")
    s.execute("""INSERT INTO socios_fts(cnpj_basico, texto)
        SELECT cnpj_basico, GROUP_CONCAT(DISTINCT nome_do_socio) FROM socios
        WHERE nome_do_socio IS NOT NULL AND TRIM(nome_do_socio) != '' GROUP BY cnpj_basico""")
    s.commit(); s.close()
    print(f"PRONTO em {time.time()-t0:.0f}s -> {DB_PATH}", flush=True)


if __name__ == "__main__":
    main()
