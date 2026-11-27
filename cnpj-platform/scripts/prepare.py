"""
Step 2 - Prepare
Reads the downloaded ZIP files and consolidates them into a SQLite database.
"""

import os
import io
import sqlite3
import logging
import zipfile
import yaml
import pandas as pd
from tqdm import tqdm

# ── Paths & Config ──────────────────────────────────────────────────────────────
PATH_PROJECT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH_CONFIG  = os.path.join(PATH_PROJECT, 'config', 'config.yaml')

with open(PATH_CONFIG, encoding='utf-8') as f:
    config = yaml.safe_load(f)

PATH_INCOMING = os.path.join(PATH_PROJECT, config['data_incoming'])
PATH_DB       = os.path.join(PATH_PROJECT, config['db_path'])
PATH_LOGS     = os.path.join(PATH_PROJECT, config['logs_dir'])

CSV_SEP   = config['csv_sep']
CSV_DEC   = config['csv_dec']
CSV_QUOTE = config['csv_quote']
CSV_ENC   = config['csv_enc']
DTYPES    = config['dtypes']
CHUNK_SIZE = 50_000

os.makedirs(os.path.dirname(PATH_DB), exist_ok=True)
os.makedirs(PATH_LOGS, exist_ok=True)

logging.basicConfig(
    filename=os.path.join(PATH_LOGS, 'prepare.log'),
    level=logging.INFO,
    format='%(asctime)s | %(levelname)s | %(message)s'
)

# Tables with a meaningful PK → use INSERT OR REPLACE to handle duplicates
UPSERT_TABLES = {
    'empresas', 'estabelecimentos', 'simples',
    'motivos', 'municipios', 'natureza', 'qualificacoes', 'paises', 'cnaes'
}

SCHEMA = """
CREATE TABLE empresas (
    cnpj_basico TEXT PRIMARY KEY,
    razao_social TEXT,
    natureza_juridica TEXT,
    qualificacao_do_responsavel TEXT,
    capital_social TEXT,
    porte_da_empresa TEXT,
    ente_federativo_responsavel TEXT
);
CREATE TABLE estabelecimentos (
    cnpj_basico TEXT,
    cnpj_ordem TEXT,
    cnpj_dv TEXT,
    identificador_matriz_filial TEXT,
    nome_fantasia TEXT,
    situacao_cadastral TEXT,
    data_situacao_cadastral TEXT,
    motivo_situacao_cadastral TEXT,
    nome_da_cidade_no_exterior TEXT,
    pais TEXT,
    data_de_inicio_da_atividade TEXT,
    cnae_fiscal_principal TEXT,
    cnae_fiscal_secundaria TEXT,
    tipo_de_logradouro TEXT,
    logradouro TEXT,
    numero TEXT,
    complemento TEXT,
    bairro TEXT,
    cep TEXT,
    uf TEXT,
    municipio TEXT,
    ddd1 TEXT,
    telefone1 TEXT,
    ddd2 TEXT,
    telefone2 TEXT,
    ddd_do_fax TEXT,
    fax TEXT,
    correio_eletronico TEXT,
    situacao_especial TEXT,
    data_da_situacao_especial TEXT,
    PRIMARY KEY (cnpj_basico, cnpj_ordem, cnpj_dv)
);
CREATE TABLE socios (
    cnpj_basico TEXT,
    identificador_de_socio TEXT,
    nome_do_socio TEXT,
    cnpj_ou_cpf_do_socio TEXT,
    qualificacao_do_socio TEXT,
    data_de_entrada_sociedade TEXT,
    pais TEXT,
    representante_legal TEXT,
    nome_do_representante TEXT,
    qualificacao_do_representante_legal TEXT,
    faixa_etaria TEXT
);
CREATE TABLE simples (
    cnpj_basico TEXT PRIMARY KEY,
    opcao_pelo_simples TEXT,
    data_opcao_simples TEXT,
    data_exclusao_simples TEXT,
    opcao_pelo_mei TEXT,
    data_opcao_mei TEXT,
    data_exclusao_mei TEXT
);
CREATE TABLE motivos (
    codigo_motivo TEXT PRIMARY KEY,
    descricao_motivo TEXT
);
CREATE TABLE municipios (
    codigo_municipio TEXT PRIMARY KEY,
    nome_municipio TEXT
);
CREATE TABLE natureza (
    codigo_natureza_juridica TEXT PRIMARY KEY,
    descricao_natureza_juridica TEXT
);
CREATE TABLE qualificacoes (
    codigo_qualificacao TEXT PRIMARY KEY,
    descricao_qualificacao TEXT
);
CREATE TABLE paises (
    codigo_pais TEXT PRIMARY KEY,
    nome_pais TEXT
);
CREATE TABLE cnaes (
    codigo TEXT PRIMARY KEY,
    descricao TEXT
);
"""

INDEXES = [
    "CREATE INDEX idx_est_cnpj   ON estabelecimentos(cnpj_basico)",
    "CREATE INDEX idx_est_uf     ON estabelecimentos(uf)",
    "CREATE INDEX idx_est_sit    ON estabelecimentos(situacao_cadastral)",
    "CREATE INDEX idx_est_cnae   ON estabelecimentos(cnae_fiscal_principal)",
    "CREATE INDEX idx_est_mun    ON estabelecimentos(municipio)",
    "CREATE INDEX idx_est_matriz ON estabelecimentos(cnpj_basico, identificador_matriz_filial)",
    "CREATE INDEX idx_soc_cnpj   ON socios(cnpj_basico)",
    "CREATE INDEX idx_sim_cnpj   ON simples(cnpj_basico)",
]


# ── Helpers ─────────────────────────────────────────────────────────────────────

def clean(v):
    """Convert empty/NaN values to None for SQLite NULL."""
    if v is None or (isinstance(v, float) and v != v):
        return None
    s = str(v).strip()
    return None if s in ('', 'nan') else s


def collect_zip_files(prefix: str) -> list[str]:
    result = []
    for root, _, files in os.walk(PATH_INCOMING):
        for fname in files:
            if fname.lower().endswith('.zip') and \
               os.path.splitext(fname)[0].lower().startswith(prefix.lower()):
                result.append(os.path.join(root, fname))
    return sorted(result)


def process_table(con: sqlite3.Connection, prefix: str, dtypes: dict) -> None:
    zip_files = collect_zip_files(prefix)
    if not zip_files:
        tqdm.write(f'  [SKIP] No ZIP files found for: {prefix}')
        logging.warning(f'No ZIPs for: {prefix}')
        return

    col_names    = list(dtypes.keys())
    placeholders = ', '.join(['?'] * len(col_names))
    verb         = 'INSERT OR REPLACE' if prefix in UPSERT_TABLES else 'INSERT'
    sql          = f"{verb} INTO {prefix} ({', '.join(col_names)}) VALUES ({placeholders})"

    for zip_path in tqdm(zip_files, desc=f'  {prefix}', unit='zip'):
        zip_fname = os.path.basename(zip_path)
        logging.info(f'Reading: {zip_fname}')
        try:
            with zipfile.ZipFile(zip_path, 'r') as zf:
                inner = zf.namelist()
                if len(inner) != 1:
                    raise ValueError(f'Expected 1 file inside ZIP, found {len(inner)}.')
                with zf.open(inner[0]) as raw:
                    content = raw.read()

            buf = io.BytesIO(content)
            for chunk in pd.read_csv(
                buf,
                sep=CSV_SEP, decimal=CSV_DEC, quotechar=CSV_QUOTE,
                encoding=CSV_ENC, header=None, names=col_names,
                dtype=str, chunksize=CHUNK_SIZE, on_bad_lines='skip',
            ):
                rows = [tuple(clean(v) for v in row)
                        for row in chunk.itertuples(index=False, name=None)]
                con.executemany(sql, rows)
                con.commit()

        except Exception as e:
            tqdm.write(f'  [ERROR] {zip_fname}: {e}')
            logging.error(f'Error processing {zip_fname}: {e}')

    tqdm.write(f'  Done: {prefix}')
    logging.info(f'Done: {prefix}')


# ── Main ─────────────────────────────────────────────────────────────────────────

def main():
    tqdm.write('=' * 50)
    tqdm.write(' CNPJ API Lite — Step 2: Prepare')
    tqdm.write('=' * 50)

    con = sqlite3.connect(PATH_DB)

    # Fast write pragmas
    con.executescript("""
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous  = OFF;
        PRAGMA cache_size   = -500000;
        PRAGMA temp_store   = MEMORY;
    """)

    # Drop all existing tables for a clean rebuild
    tqdm.write('\nDropping existing tables...')
    for t in list(DTYPES.keys()) + ['nomes_fts', 'socios_fts']:
        con.execute(f'DROP TABLE IF EXISTS {t}')
    con.commit()

    # Create schema
    con.executescript(SCHEMA)
    con.commit()

    # Insert all data
    for prefix, dtypes in DTYPES.items():
        tqdm.write(f'\nProcessing: {prefix}')
        process_table(con, prefix, dtypes)

    # Create indexes
    tqdm.write('\nCreating indexes...')
    for idx in INDEXES:
        con.execute(idx)
    con.commit()
    tqdm.write('  Done.')

    # Build FTS5 tables
    tqdm.write('\nBuilding FTS indexes...')

    con.execute("""
        CREATE VIRTUAL TABLE nomes_fts USING fts5(
            cnpj_basico UNINDEXED,
            texto,
            tokenize='unicode61 remove_diacritics 1'
        )
    """)
    tqdm.write('  Indexing nomes...')
    con.execute("""
        INSERT INTO nomes_fts(cnpj_basico, texto)
        SELECT e.cnpj_basico,
               COALESCE(e.razao_social, '') || ' ' || COALESCE((
                   SELECT GROUP_CONCAT(DISTINCT est2.nome_fantasia)
                   FROM estabelecimentos est2
                   WHERE est2.cnpj_basico = e.cnpj_basico
                     AND est2.nome_fantasia IS NOT NULL
                     AND TRIM(est2.nome_fantasia) != ''
               ), '')
        FROM empresas e
    """)
    con.commit()

    con.execute("""
        CREATE VIRTUAL TABLE socios_fts USING fts5(
            cnpj_basico UNINDEXED,
            texto,
            tokenize='unicode61 remove_diacritics 1'
        )
    """)
    tqdm.write('  Indexing socios...')
    con.execute("""
        INSERT INTO socios_fts(cnpj_basico, texto)
        SELECT cnpj_basico, GROUP_CONCAT(DISTINCT nome_do_socio)
        FROM socios
        WHERE nome_do_socio IS NOT NULL AND TRIM(nome_do_socio) != ''
        GROUP BY cnpj_basico
    """)
    con.commit()
    tqdm.write('  Done.')

    tqdm.write('\nRunning ANALYZE...')
    con.execute('ANALYZE')
    con.commit()

    con.execute('PRAGMA synchronous = FULL')
    con.close()

    tqdm.write('\nPreparation complete. Run Step 3 to start the API.')


if __name__ == '__main__':
    main()
