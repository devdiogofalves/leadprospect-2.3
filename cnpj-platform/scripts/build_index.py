#!/usr/bin/env python3
"""Gera os índices Parquet para o painel de consulta CNPJ:
  - nomes.parquet    (busca por nome/razão social + UF/município/situação/CNAE)
  - socios.parquet   (busca por sócio)
  - cnaes.parquet    (lista de CNAEs)
"""
import glob
import os
import time

import duckdb

SHARDS = os.environ.get("CNPJ_SHARDS", "/opt/cnpj-api/shards")
OUTDIR = os.environ.get("CNPJ_INDEX", "/opt/cnpj-api/data")
os.makedirs(OUTDIR, exist_ok=True)

files = sorted(glob.glob(os.path.join(SHARDS, "*.ndjson")))
if not files:
    raise SystemExit("Nenhum shard em " + SHARDS)

con = duckdb.connect()
con.execute("PRAGMA threads=8")
t0 = time.time()

print("nomes.parquet...", flush=True)
con.execute(f"""
COPY (
  SELECT cnpj, razao_social, nome_fantasia, uf, municipio, codigo_municipio,
         situacao_cadastral, cnae_principal
  FROM read_json('{SHARDS}/*.ndjson', format='newline_delimited', ignore_errors=true)
  WHERE len(cnpj)=14
) TO '{OUTDIR}/nomes.parquet' (FORMAT PARQUET)
""")

print("socios.parquet...", flush=True)
con.execute(f"""
COPY (
  SELECT q.cnpj[1:8] AS cnpj_basico, s.nome_socio, s.qualificacao_socio, s.cnpj_cpf_socio,
         s.data_entrada_sociedade, s.faixa_etaria
  FROM (SELECT cnpj, unnest(QSA) AS s FROM read_json('{SHARDS}/*.ndjson', format='newline_delimited', ignore_errors=true)) q
  WHERE s.nome_socio IS NOT NULL AND len(q.cnpj)=14
) TO '{OUTDIR}/socios.parquet' (FORMAT PARQUET)
""")

print("cnaes.parquet...", flush=True)
con.execute(f"""
COPY (
  SELECT DISTINCT c.codigo, c.descricao
  FROM (SELECT unnest(cnaes) AS c FROM read_json('{SHARDS}/*.ndjson', format='newline_delimited', ignore_errors=true)) t
  WHERE c.codigo IS NOT NULL
  ORDER BY c.codigo
) TO '{OUTDIR}/cnaes.parquet' (FORMAT PARQUET)
""")

con.close()
for f in ["nomes.parquet", "socios.parquet", "cnaes.parquet"]:
    p = os.path.join(OUTDIR, f)
    print(f"{f}: {os.path.getsize(p)/1073741824:.2f} GB")
print(f"OK em {time.time()-t0:.0f}s", flush=True)
