"""
Step 3 - API
Starts a local FastAPI server to query CNPJ data.
Access at http://localhost:8000
"""

import os
import re
import math
import csv
import io
import sqlite3
import yaml
from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse, Response
from fastapi.staticfiles import StaticFiles
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

# ── Paths & Config ──────────────────────────────────────────────────────────────
PATH_PROJECT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH_CONFIG  = os.path.join(PATH_PROJECT, 'config', 'config.yaml')
PATH_STATIC  = os.path.join(PATH_PROJECT, 'static')

with open(PATH_CONFIG, encoding='utf-8') as f:
    config = yaml.safe_load(f)

PATH_DB = os.path.join(PATH_PROJECT, config['db_path'])

# ── Database (persistent connection) ───────────────────────────────────────────
_con: sqlite3.Connection | None = None


def db() -> sqlite3.Connection:
    global _con
    if _con is None:
        if not os.path.exists(PATH_DB):
            raise HTTPException(
                status_code=503,
                detail='Banco de dados não encontrado. Execute o Passo 2 primeiro.'
            )
        _con = sqlite3.connect(PATH_DB, check_same_thread=False)
        _con.row_factory = sqlite3.Row
        _con.execute('PRAGMA journal_mode = WAL')
        _con.execute('PRAGMA cache_size   = -200000')
    return _con


# ── Lookup tables in memory ─────────────────────────────────────────────────────
LOOKUPS: dict[str, dict] = {}


def load_lookups():
    con = db()
    for table, key_col, val_col in [
        ('municipios',    'codigo_municipio',        'nome_municipio'),
        ('natureza',      'codigo_natureza_juridica', 'descricao_natureza_juridica'),
        ('qualificacoes', 'codigo_qualificacao',      'descricao_qualificacao'),
        ('motivos',       'codigo_motivo',            'descricao_motivo'),
        ('paises',        'codigo_pais',              'nome_pais'),
        ('cnaes',         'codigo',                  'descricao'),
    ]:
        try:
            rows = con.execute(f'SELECT {key_col}, {val_col} FROM {table}').fetchall()
            LOOKUPS[table] = {row[0]: row[1] for row in rows}
        except Exception:
            LOOKUPS[table] = {}


# ── App ─────────────────────────────────────────────────────────────────────────
app = FastAPI(title='CNPJ API Lite', docs_url='/docs')


@app.on_event('startup')
def startup():
    load_lookups()


# ── Helpers ─────────────────────────────────────────────────────────────────────

def row_dict(row) -> dict:
    return {k: row[k] for k in row.keys()} if row else {}


def clean_cnpj(cnpj: str) -> str:
    return re.sub(r'\D', '', cnpj)


def fts_query(text: str) -> str:
    """Sanitize user input and build FTS5 MATCH query (all words required)."""
    words = re.sub(r'["\*\-\(\)\^\.]', ' ', text).split()
    return ' '.join(f'"{w}"' for w in words if w)


PAGE_SIZE = 10

VALID_ORDERS = {
    'razao_social': 'e.razao_social',
    'nome_fantasia': 'est.nome_fantasia',
    'uf':            'est.uf',
    'situacao':      'est.situacao_cadastral',
}


# ── CNPJ detail ─────────────────────────────────────────────────────────────────

@app.get('/api/cnpj/{cnpj}')
def buscar_cnpj(cnpj: str):
    cnpj_clean = clean_cnpj(cnpj)
    if len(cnpj_clean) != 14:
        raise HTTPException(status_code=400, detail='CNPJ deve ter 14 dígitos.')

    basico = cnpj_clean[:8]
    ordem  = cnpj_clean[8:12]
    dv     = cnpj_clean[12:14]
    con    = db()

    emp = row_dict(con.execute(
        'SELECT * FROM empresas WHERE cnpj_basico = ?', (basico,)
    ).fetchone())
    if not emp:
        raise HTTPException(status_code=404, detail='CNPJ não encontrado.')

    est = row_dict(con.execute(
        'SELECT * FROM estabelecimentos WHERE cnpj_basico = ? AND cnpj_ordem = ? AND cnpj_dv = ?',
        (basico, ordem, dv)
    ).fetchone())

    socios = [row_dict(r) for r in con.execute(
        'SELECT * FROM socios WHERE cnpj_basico = ?', (basico,)
    ).fetchall()]

    sim = row_dict(con.execute(
        'SELECT * FROM simples WHERE cnpj_basico = ?', (basico,)
    ).fetchone())

    # Enrich with in-memory lookups (zero extra SQL queries)
    emp['natureza_juridica_descricao']           = LOOKUPS['natureza'].get(emp.get('natureza_juridica'))
    emp['qualificacao_do_responsavel_descricao'] = LOOKUPS['qualificacoes'].get(emp.get('qualificacao_do_responsavel'))
    est['municipio_nome']                        = LOOKUPS['municipios'].get(est.get('municipio'))
    est['motivo_situacao_cadastral_descricao']   = LOOKUPS['motivos'].get(est.get('motivo_situacao_cadastral'))
    est['pais_nome']                             = LOOKUPS['paises'].get(est.get('pais'))
    for s in socios:
        s['qualificacao_do_socio_descricao'] = LOOKUPS['qualificacoes'].get(s.get('qualificacao_do_socio'))

    return {'empresa': emp, 'estabelecimento': est, 'socios': socios, 'simples': sim}


# ── CNAE list ───────────────────────────────────────────────────────────────────

@app.get('/api/cnaes')
def get_cnaes():
    return [
        {'codigo': k, 'descricao': v}
        for k, v in sorted(LOOKUPS.get('cnaes', {}).items())
    ]


# ── Municipio list ───────────────────────────────────────────────────────────────

@app.get('/api/municipios')
def get_municipios():
    return [
        {'codigo': k, 'nome': v}
        for k, v in sorted(LOOKUPS.get('municipios', {}).items(), key=lambda x: x[1])
    ]


# ── Advanced search ──────────────────────────────────────────────────────────────

@app.get('/api/search')
def search_all(
    nome: str = '', cnpj: str = '', socio: str = '',
    uf: str = '', municipio: str = '', situacao: str = '', cnae: str = '',
    page: int = 1, page_size: int = 10, order_by: str = 'razao_social'
):
    nome       = nome.strip()
    cnpj_dig   = re.sub(r'\D', '', cnpj.strip())
    socio      = socio.strip()
    ufs        = [u.strip().upper() for u in uf.split(',') if u.strip()]
    municipios = [m.strip() for m in municipio.split(',') if m.strip()]
    situacoes  = [s.strip() for s in situacao.split(',') if s.strip()]
    cnaes      = [c.strip() for c in cnae.split(',') if c.strip()]

    if not any([nome, cnpj_dig, socio, ufs, municipios, situacoes, cnaes]):
        raise HTTPException(status_code=400, detail='Preencha ao menos um campo de busca.')

    order_col  = VALID_ORDERS.get(order_by, 'e.razao_social')
    conditions = []
    params     = []

    # Use FTS as base when searching by name (fast full-text index)
    if nome:
        from_clause = """
            FROM nomes_fts nf
            JOIN empresas e ON nf.cnpj_basico = e.cnpj_basico
            JOIN estabelecimentos est
                ON nf.cnpj_basico = est.cnpj_basico
                AND est.identificador_matriz_filial = '1'
        """
        conditions.append('nomes_fts MATCH ?')
        params.append(fts_query(nome))
    else:
        from_clause = """
            FROM empresas e
            JOIN estabelecimentos est
                ON e.cnpj_basico = est.cnpj_basico
                AND est.identificador_matriz_filial = '1'
        """

    if len(cnpj_dig) >= 8:
        conditions.append('e.cnpj_basico = ?')
        params.append(cnpj_dig[:8])

    if ufs:
        placeholders = ','.join(['?'] * len(ufs))
        conditions.append(f'est.uf IN ({placeholders})')
        params.extend(ufs)

    if situacoes:
        placeholders = ','.join(['?'] * len(situacoes))
        conditions.append(f'est.situacao_cadastral IN ({placeholders})')
        params.extend(situacoes)

    if socio:
        conditions.append(
            'e.cnpj_basico IN (SELECT cnpj_basico FROM socios_fts WHERE socios_fts MATCH ?)'
        )
        params.append(fts_query(socio))

    if municipios:
        placeholders = ','.join(['?'] * len(municipios))
        conditions.append(f'est.municipio IN ({placeholders})')
        params.extend(municipios)

    if cnaes:
        placeholders = ','.join(['?'] * len(cnaes))
        conditions.append(f'est.cnae_fiscal_principal IN ({placeholders})')
        params.extend(cnaes)

    where  = ('WHERE ' + ' AND '.join(conditions)) if conditions else ''
    con    = db()
    page_size = max(1, min(page_size, 100))
    total  = con.execute(f'SELECT COUNT(*) {from_clause} {where}', params).fetchone()[0]
    pages  = max(1, math.ceil(total / page_size))
    page   = max(1, min(page, pages))
    offset = (page - 1) * page_size

    rows = con.execute(
        f"""
        SELECT e.cnpj_basico, e.razao_social,
               est.cnpj_ordem, est.cnpj_dv, est.nome_fantasia,
               est.uf, est.situacao_cadastral, est.municipio
        {from_clause}
        {where}
        ORDER BY {order_col}
        LIMIT {page_size} OFFSET {offset}
        """,
        params
    ).fetchall()

    results = [
        {
            'cnpj':               (row['cnpj_basico'] or '') + (row['cnpj_ordem'] or '') + (row['cnpj_dv'] or ''),
            'razao_social':       row['razao_social'],
            'nome_fantasia':      row['nome_fantasia'],
            'municipio':          LOOKUPS['municipios'].get(row['municipio']),
            'uf':                 row['uf'],
            'situacao_cadastral': row['situacao_cadastral'],
        }
        for row in rows
    ]

    return {'results': results, 'total': total, 'page': page, 'pages': pages}


# ── Export CSV ───────────────────────────────────────────────────────────────────

EXPORT_LIMIT = 100_000

@app.get('/api/export')
def export_csv(
    nome: str = '', cnpj: str = '', socio: str = '',
    uf: str = '', municipio: str = '', situacao: str = '', cnae: str = '',
    order_by: str = 'razao_social'
):
    nome       = nome.strip()
    cnpj_dig   = re.sub(r'\D', '', cnpj.strip())
    socio      = socio.strip()
    ufs        = [u.strip().upper() for u in uf.split(',') if u.strip()]
    municipios = [m.strip() for m in municipio.split(',') if m.strip()]
    situacoes  = [s.strip() for s in situacao.split(',') if s.strip()]
    cnaes      = [c.strip() for c in cnae.split(',') if c.strip()]

    if not any([nome, cnpj_dig, socio, ufs, municipios, situacoes, cnaes]):
        raise HTTPException(status_code=400, detail='Preencha ao menos um filtro.')

    order_col  = VALID_ORDERS.get(order_by, 'e.razao_social')
    conditions = []
    params     = []

    if nome:
        from_clause = """
            FROM nomes_fts nf
            JOIN empresas e ON nf.cnpj_basico = e.cnpj_basico
            JOIN estabelecimentos est
                ON nf.cnpj_basico = est.cnpj_basico
                AND est.identificador_matriz_filial = '1'
        """
        conditions.append('nomes_fts MATCH ?')
        params.append(fts_query(nome))
    else:
        from_clause = """
            FROM empresas e
            JOIN estabelecimentos est
                ON e.cnpj_basico = est.cnpj_basico
                AND est.identificador_matriz_filial = '1'
        """

    if len(cnpj_dig) >= 8:
        conditions.append('e.cnpj_basico = ?')
        params.append(cnpj_dig[:8])
    if ufs:
        conditions.append(f'est.uf IN ({",".join(["?"]*len(ufs))})')
        params.extend(ufs)
    if situacoes:
        conditions.append(f'est.situacao_cadastral IN ({",".join(["?"]*len(situacoes))})')
        params.extend(situacoes)
    if socio:
        conditions.append('e.cnpj_basico IN (SELECT cnpj_basico FROM socios_fts WHERE socios_fts MATCH ?)')
        params.append(fts_query(socio))
    if municipios:
        conditions.append(f'est.municipio IN ({",".join(["?"]*len(municipios))})')
        params.extend(municipios)
    if cnaes:
        conditions.append(f'est.cnae_fiscal_principal IN ({",".join(["?"]*len(cnaes))})')
        params.extend(cnaes)

    where = ('WHERE ' + ' AND '.join(conditions)) if conditions else ''
    con   = db()
    rows  = con.execute(
        f"""
        SELECT e.cnpj_basico, est.cnpj_ordem, est.cnpj_dv,
               e.razao_social, est.nome_fantasia,
               est.cnae_fiscal_principal,
               est.tipo_de_logradouro, est.logradouro, est.numero, est.complemento,
               est.bairro, est.cep, est.municipio, est.uf,
               est.ddd1, est.telefone1, est.correio_eletronico,
               est.situacao_cadastral, est.data_situacao_cadastral,
               est.data_de_inicio_da_atividade,
               e.capital_social, e.porte_da_empresa
        {from_clause}
        {where}
        ORDER BY {order_col}
        LIMIT {EXPORT_LIMIT}
        """,
        params
    ).fetchall()

    SIT_LABEL = {'01':'Nula','02':'Ativa','03':'Suspensa','04':'Inapta','08':'Baixada'}

    def generate():
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow([
            'CNPJ', 'Razão Social', 'Nome Fantasia', 'CNAE Principal', 'CNAE Descrição',
            'Logradouro', 'Número', 'Complemento', 'Bairro', 'CEP', 'Município', 'UF',
            'DDD', 'Telefone', 'E-mail',
            'Situação', 'Data Situação', 'Data Abertura',
            'Capital Social', 'Porte'
        ])
        yield b'\xef\xbb\xbf' + buf.getvalue().encode('utf-8')  # BOM + header
        for row in rows:
            buf = io.StringIO()
            writer = csv.writer(buf)
            cnpj_fmt = (row[0] or '') + (row[1] or '') + (row[2] or '')
            logradouro = ' '.join(filter(None, [row[6], row[7]]))
            writer.writerow([
                cnpj_fmt,
                row[3], row[4],
                row[5], LOOKUPS['cnaes'].get(row[5], ''),
                logradouro, row[8], row[9], row[10], row[11],
                LOOKUPS['municipios'].get(row[12], ''), row[13],
                row[14], row[15], row[16],
                SIT_LABEL.get(row[17], row[17]), row[18], row[19],
                row[20], row[21]
            ])
            yield buf.getvalue().encode('utf-8')

    total = con.execute(f'SELECT COUNT(*) {from_clause} {where}', params).fetchone()[0]
    truncated = total > EXPORT_LIMIT
    headers   = {
        'Content-Disposition': 'attachment; filename="cnpj_export.csv"',
        'X-Total-Count': str(total),
        'X-Truncated':   str(truncated),
    }
    return StreamingResponse(generate(), media_type='text/csv', headers=headers)


# ── Export Excel ─────────────────────────────────────────────────────────────────

HEADERS_XLS = [
    'CNPJ', 'Razão Social', 'Nome Fantasia', 'CNAE Principal', 'CNAE Descrição',
    'Logradouro', 'Número', 'Complemento', 'Bairro', 'CEP', 'Município', 'UF',
    'DDD', 'Telefone', 'E-mail', 'Situação', 'Data Situação', 'Data Abertura',
    'Capital Social', 'Porte'
]

@app.get('/api/export/excel')
def export_excel(
    nome: str = '', cnpj: str = '', socio: str = '',
    uf: str = '', municipio: str = '', situacao: str = '', cnae: str = '',
    order_by: str = 'razao_social'
):
    nome       = nome.strip()
    cnpj_dig   = re.sub(r'\D', '', cnpj.strip())
    socio      = socio.strip()
    ufs        = [u.strip().upper() for u in uf.split(',') if u.strip()]
    municipios = [m.strip() for m in municipio.split(',') if m.strip()]
    situacoes  = [s.strip() for s in situacao.split(',') if s.strip()]
    cnaes      = [c.strip() for c in cnae.split(',') if c.strip()]

    if not any([nome, cnpj_dig, socio, ufs, municipios, situacoes, cnaes]):
        raise HTTPException(status_code=400, detail='Preencha ao menos um filtro.')

    order_col  = VALID_ORDERS.get(order_by, 'e.razao_social')
    conditions = []
    params     = []

    if nome:
        from_clause = """
            FROM nomes_fts nf
            JOIN empresas e ON nf.cnpj_basico = e.cnpj_basico
            JOIN estabelecimentos est
                ON nf.cnpj_basico = est.cnpj_basico
                AND est.identificador_matriz_filial = '1'
        """
        conditions.append('nomes_fts MATCH ?')
        params.append(fts_query(nome))
    else:
        from_clause = """
            FROM empresas e
            JOIN estabelecimentos est
                ON e.cnpj_basico = est.cnpj_basico
                AND est.identificador_matriz_filial = '1'
        """

    if len(cnpj_dig) >= 8:
        conditions.append('e.cnpj_basico = ?')
        params.append(cnpj_dig[:8])
    if ufs:
        conditions.append(f'est.uf IN ({",".join(["?"]*len(ufs))})')
        params.extend(ufs)
    if situacoes:
        conditions.append(f'est.situacao_cadastral IN ({",".join(["?"]*len(situacoes))})')
        params.extend(situacoes)
    if socio:
        conditions.append('e.cnpj_basico IN (SELECT cnpj_basico FROM socios_fts WHERE socios_fts MATCH ?)')
        params.append(fts_query(socio))
    if municipios:
        conditions.append(f'est.municipio IN ({",".join(["?"]*len(municipios))})')
        params.extend(municipios)
    if cnaes:
        conditions.append(f'est.cnae_fiscal_principal IN ({",".join(["?"]*len(cnaes))})')
        params.extend(cnaes)

    where = ('WHERE ' + ' AND '.join(conditions)) if conditions else ''
    con   = db()
    rows  = con.execute(
        f"""
        SELECT e.cnpj_basico, est.cnpj_ordem, est.cnpj_dv,
               e.razao_social, est.nome_fantasia,
               est.cnae_fiscal_principal,
               est.tipo_de_logradouro, est.logradouro, est.numero, est.complemento,
               est.bairro, est.cep, est.municipio, est.uf,
               est.ddd1, est.telefone1, est.correio_eletronico,
               est.situacao_cadastral, est.data_situacao_cadastral,
               est.data_de_inicio_da_atividade,
               e.capital_social, e.porte_da_empresa
        {from_clause}
        {where}
        ORDER BY {order_col}
        LIMIT {EXPORT_LIMIT}
        """,
        params
    ).fetchall()

    SIT_LABEL = {'01':'Nula','02':'Ativa','03':'Suspensa','04':'Inapta','08':'Baixada'}

    wb = Workbook()
    ws = wb.active
    ws.title = 'CNPJ'

    header_font = Font(bold=True, color='FFFFFF')
    header_fill = PatternFill(fill_type='solid', fgColor='1A3C5E')
    ws.append(HEADERS_XLS)
    for cell in ws[1]:
        cell.font  = header_font
        cell.fill  = header_fill

    for row in rows:
        cnpj_fmt   = (row[0] or '') + (row[1] or '') + (row[2] or '')
        logradouro = ' '.join(filter(None, [row[6], row[7]]))
        ws.append([
            cnpj_fmt, row[3], row[4],
            row[5], LOOKUPS['cnaes'].get(row[5], ''),
            logradouro, row[8], row[9], row[10], row[11],
            LOOKUPS['municipios'].get(row[12], ''), row[13],
            row[14], row[15], row[16],
            SIT_LABEL.get(row[17], row[17]), row[18], row[19],
            row[20], row[21]
        ])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)

    return Response(
        content=buf.read(),
        media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers={'Content-Disposition': 'attachment; filename="cnpj_export.xlsx"'}
    )


# ── Static files (frontend) ──────────────────────────────────────────────────────
app.mount('/', StaticFiles(directory=PATH_STATIC, html=True), name='static')
