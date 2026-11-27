#!/usr/bin/env python3
"""API local de CNPJ (plataforma consulta.contatte.com.br)

Fonte: shards NDJSON da base consolidada (OpenCNPJ / Receita Federal).
- Consulta por CNPJ: lê somente o shard do prefixo (rápido).
- Busca por nome/UF/municício: usa o Parquet de nomes (build_index.py).

Endpoints (compatíveis com o cnpj-api-lite original):
  GET /api/cnpj/{cnpj}
  GET /api/search?nome=&uf=&municipio=&situacao=&page=&page_size=
"""
import glob
import os
import re

import threading
import duckdb
import requests
from auth import hash_senha, verificar_senha, criar_token, validar_token
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles

SHARDS_DIR = os.environ.get("CNPJ_SHARDS", "/opt/cnpj-api/shards")
INDEX_DIR = os.environ.get("CNPJ_INDEX", "/opt/cnpj-api/data")
NOMES_PARQUET = os.path.join(INDEX_DIR, "nomes.parquet")
STATIC_DIR = os.environ.get("CNPJ_STATIC", "/opt/cnpj-api/static")
SQLITE_DB = os.environ.get("CNPJ_SQLITE", "/opt/cnpj-api/data/cnpj.db")
SUPABASE_URL = os.environ.get("SUPABASE_URL", "http://api-gw:8000").rstrip("/")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")

app = FastAPI(title="Consulta CNPJ — Contatte", version="2.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
# ─── Banco de usuários (PostgREST) ────────────────────────────────────────────
def db_users(method: str, query: str = "", payload: dict | None = None):
    url = f"{SUPABASE_URL}/rest/v1/consulta_users{query}"
    h = {"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}", "Content-Type": "application/json"}
    if method == "GET":
        r = requests.get(url, headers=h, timeout=20)
    elif method == "POST":
        r = requests.post(url, headers={**h, "Prefer": "return=representation"}, json=payload, timeout=20)
    elif method == "PATCH":
        r = requests.patch(url, headers={**h, "Prefer": "return=representation"}, json=payload, timeout=20)
    else:
        r = requests.delete(url, headers=h, timeout=20)
    if r.status_code >= 400:
        raise RuntimeError(r.text[:200])
    return r.json() if r.text.strip() else []


def usuario_da_request(req: Request):
    tok = req.cookies.get("consulta_token") or (req.headers.get("Authorization") or "").replace("Bearer ", "")
    return validar_token(tok)


@app.middleware("http")
async def proteger(req: Request, call_next):
    path = req.url.path
    internal = os.environ.get("CNPJ_INTERNAL_TOKEN", "")
    if internal and req.headers.get("x-internal-token") == internal:
        req.state.auth = {"u": "internal", "r": "service"}
        return await call_next(req)
    publico = path in ("/api/login", "/login", "/login.html", "/admin.html") or path.startswith("/assets/") or path in ("/pwa-icon.png", "/favicon.ico")
    if publico:
        return await call_next(req)
    auth = usuario_da_request(req)
    if not auth and (path.startswith("/api/") or path in ("/", "/index.html", "/guia.html")):
        if path.startswith("/api/"):
            return JSONResponse({"detail": "Não autenticado"}, status_code=401)
        from fastapi.responses import RedirectResponse
        return RedirectResponse("/login.html", status_code=302)
    req.state.auth = auth
    return await call_next(req)


@app.get("/api/me")
def api_me(req: Request):
    a = getattr(req.state, "auth", None)
    return {"usuario": a.get("u"), "perfil": a.get("r")} if a else {"usuario": None}


@app.post("/api/login")
def api_login(req: Request, body: dict):
    username = str(body.get("usuario") or "").strip()
    senha = str(body.get("senha") or "")
    if not username or not senha:
        raise HTTPException(400, "Informe usuário e senha")
    try:
        rows = db_users("GET", f"?username=eq.{requests.utils.quote(username)}")
    except Exception as e:
        raise HTTPException(500, str(e))
    if not rows or not rows[0].get("active", True):
        raise HTTPException(401, "Usuário ou senha inválidos")
    if not verificar_senha(senha, rows[0]["password_hash"]):
        raise HTTPException(401, "Usuário ou senha inválidos")
    token = criar_token(username, rows[0].get("role", "user"))
    resp = JSONResponse({"ok": True, "usuario": username, "perfil": rows[0].get("role", "user")})
    resp.set_cookie("consulta_token", token, httponly=True, samesite="lax", max_age=43200)
    return resp


@app.post("/api/logout")
def api_logout():
    resp = JSONResponse({"ok": True})
    resp.delete_cookie("consulta_token")
    return resp


@app.get("/api/admin/users")
def api_admin_users(req: Request):
    a = getattr(req.state, "auth", None)
    if not a or a.get("r") != "admin":
        raise HTTPException(403, "Acesso negado")
    rows = db_users("GET", "?select=id,username,role,active,created_at&order=username")
    return rows


@app.post("/api/admin/users")
def api_admin_criar(req: Request, body: dict):
    a = getattr(req.state, "auth", None)
    if not a or a.get("r") != "admin":
        raise HTTPException(403, "Acesso negado")
    username = str(body.get("usuario") or "").strip()
    senha = str(body.get("senha") or "")
    role = str(body.get("perfil") or "user")
    if not username or len(senha) < 4:
        raise HTTPException(400, "Informe usuário e senha (mín. 4 caracteres)")
    if role not in ("admin", "user"):
        role = "user"
    try:
        row = db_users("POST", payload={"username": username, "password_hash": hash_senha(senha), "role": role, "active": True})
    except Exception as e:
        raise HTTPException(400, str(e))
    return {"ok": True, "id": row[0].get("id") if row else None, "usuario": username}


@app.patch("/api/admin/users/{user_id}")
def api_admin_editar(user_id: str, req: Request, body: dict):
    a = getattr(req.state, "auth", None)
    if not a or a.get("r") != "admin":
        raise HTTPException(403, "Acesso negado")
    patch: dict = {}
    if "senha" in body and str(body["senha"]).strip():
        senha = str(body["senha"]).strip()
        if len(senha) < 4:
            raise HTTPException(400, "Senha deve ter no mínimo 4 caracteres")
        patch["password_hash"] = hash_senha(senha)
    if "perfil" in body:
        role = str(body["perfil"])
        if role not in ("admin", "user"):
            raise HTTPException(400, "Perfil inválido")
        patch["role"] = role
    if "ativo" in body:
        patch["active"] = bool(body["ativo"])
    if not patch:
        raise HTTPException(400, "Nada para alterar")
    db_users("PATCH", f"?id=eq.{user_id}", patch)
    return {"ok": True}


@app.delete("/api/admin/users/{user_id}")
def api_admin_excluir(user_id: str, req: Request):
    a = getattr(req.state, "auth", None)
    if not a or a.get("r") != "admin":
        raise HTTPException(403, "Acesso negado")
    db_users("DELETE", f"?id=eq.{user_id}")
    return {"ok": True}


_tls = threading.local()


def cx():
    """Conexão DuckDB por thread (a conexão única não serve para requisições concorrentes)."""
    c = getattr(_tls, "c", None)
    if c is None:
        c = duckdb.connect()
        c.execute("PRAGMA threads=4")
        _tls.c = c
    return c


def _shard(cnpj: str) -> str:
    return os.path.join(SHARDS_DIR, f"{cnpj[:3]}.ndjson")


def _clean(cnpj: str) -> str:
    d = re.sub(r"\D", "", cnpj or "")
    return d if len(d) == 14 else ""


@app.get("/api/cnpj/{cnpj}")
def buscar_cnpj(cnpj: str):
    digits = _clean(cnpj)
    if not digits:
        raise HTTPException(status_code=400, detail="CNPJ deve ter 14 dígitos.")
    path = _shard(digits)
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="Shard não encontrado.")
    try:
        rows = cx().execute(
            """SELECT cnpj, razao_social, nome_fantasia, situacao_cadastral, matriz_filial,
                      codigo_natureza_juridica, natureza_juridica, qualificacao_responsavel,
                      capital_social, porte_empresa, ente_federativo, motivo_situacao_cadastral,
                      cnae_principal, tipo_logradouro, logradouro, numero, complemento, bairro,
                      cep, uf, codigo_municipio, municipio, email, telefones, QSA
               FROM read_json(?) WHERE cnpj = ? LIMIT 1""",
            [path, digits],
        ).fetchall()
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=str(e))
    if not rows:
        raise HTTPException(status_code=404, detail="CNPJ não encontrado.")
    (cnpj, razao, fantasia, sit, mf, cnj_cod, cnj_desc, qual_resp, cap_soc,
     porte, ente, motivo, cnae, tlog, logr, num, compl, bairro, cep, uf, cod_mun,
     municipio, email, telefones, qsa) = rows[0]
    qual = qual_resp if isinstance(qual_resp, dict) else {}
    mot = motivo if isinstance(motivo, dict) else {}
    tels = telefones if isinstance(telefones, list) else []
    empresa = {
        "cnpj_basico": digits[:8],
        "razao_social": razao,
        "natureza_juridica": cnj_cod,
        "natureza_juridica_descricao": cnj_desc,
        "qualificacao_do_responsavel": qual.get("codigo"),
        "capital_social": cap_soc,
        "porte_da_empresa": porte,
        "ente_federativo_responsavel": ente,
    }
    est = {
        "cnpj_basico": digits[:8],
        "cnpj_ordem": digits[8:12],
        "cnpj_dv": digits[12:14],
        "identificador_matriz_filial": "1" if str(mf or "").lower().startswith("matriz") else "2",
        "nome_fantasia": fantasia,
        "situacao_cadastral": sit,
        "motivo_situacao_cadastral": mot.get("descricao"),
        "cnae_fiscal_principal": cnae,
        "tipo_de_logradouro": tlog,
        "logradouro": logr,
        "numero": num,
        "complemento": compl,
        "bairro": bairro,
        "cep": cep,
        "uf": uf,
        "municipio": cod_mun,
        "municipio_nome": municipio,
        "ddd1": (tels[0].get("ddd") if tels and isinstance(tels[0], dict) else None),
        "telefone1": (tels[0].get("numero") if tels and isinstance(tels[0], dict) else None),
        "correio_eletronico": email,
    }
    socios = []
    for s in qsa if isinstance(qsa, list) else []:
        if not isinstance(s, dict):
            continue
        socios.append({
            "nome_do_socio": s.get("nome_socio"),
            "cnpj_ou_cpf_do_socio": s.get("cnpj_cpf_socio"),
            "qualificacao_do_socio": s.get("qualificacao_socio"),
            "data_de_entrada_sociedade": s.get("data_entrada_sociedade"),
            "faixa_etaria": s.get("faixa_etaria"),
        })
    return {"empresa": empresa, "estabelecimento": est, "socios": socios}


SOCIORS_PARQUET = os.path.join(INDEX_DIR, "socios.parquet")
CNAES_PARQUET = os.path.join(INDEX_DIR, "cnaes.parquet")


@app.get("/api/search")
def search_all(
    nome: str = "", cnpj: str = "", socio: str = "",
    uf: str = "", municipio: str = "", situacao: str = "", cnae: str = "",
    page: int = 1, page_size: int = 10, order_by: str = "razao_social",
):
    if not os.path.exists(NOMES_PARQUET):
        raise HTTPException(status_code=503, detail="Índice de nomes ainda não construído.")
    conds, params = [], []
    # Sócio -> restringe os CNPJs (via Parquet de sócios)
    if socio.strip():
        if os.path.exists(SOCIORS_PARQUET):
            base = cx().execute(
                """SELECT n.cnpj FROM read_parquet(?) s
                   JOIN read_parquet(?) n ON n.cnpj[1:8] = s.cnpj_basico
                   WHERE upper(strip_accents(s.nome_socio)) LIKE upper(strip_accents(?))""",
                [SOCIORS_PARQUET, NOMES_PARQUET, f"%{socio.strip().upper()}%"],
            ).fetchall()
            lista = [r[0] for r in base]
            if not lista:
                return {"results": [], "total": 0, "page": 1, "pages": 1}
            conds.append("cnpj IN (" + ",".join(f"'{c}'" for c in lista[:2000]) + ")")
    score_parts: list[str] = []
    score_params: list = []
    if nome.strip():
        toks = [t for t in re.split(r"\s+", nome.strip()) if len(t) > 2][:5]
        if toks:
            # Filtro obrigatório pela palavra principal (evita scan caro com muitos ORs)
            conds.append("strip_accents(razao_social || ' ' || nome_fantasia) ILIKE ?")
            params.append(f"%{toks[0]}%")
            for t in toks:
                score_parts.append(
                    "CASE WHEN strip_accents(razao_social || ' ' || nome_fantasia || ' ' || municipio) ILIKE ? THEN 1 ELSE 0 END"
                )
                score_params.append(f"%{t}%")
    if cnpj.strip():
        d = re.sub(r"\D", "", cnpj)
        if len(d) >= 8:
            conds.append("cnpj LIKE ?")
            params.append(d[:8] + "%")
    if uf.strip():
        conds.append("uf = ?")
        params.append(uf.strip().upper())
    if municipio.strip():
        conds.append("upper(strip_accents(municipio)) LIKE upper(strip_accents(?))")
        params.append(f"%{municipio.strip()}%")
    if situacao.strip():
        conds.append("situacao_cadastral = ?")
        params.append(situacao.strip())
    if cnae.strip():
        conds.append("(cnae_principal LIKE ? OR CAST(cnae_principal AS VARCHAR) = ?)")
        params += [f"{cnae.strip()}%", cnae.strip()]
    if not conds:
        raise HTTPException(status_code=400, detail="Preencha ao menos um campo de busca.")
    where = " AND ".join(conds)
    page_size = max(1, min(page_size, 100))
    offset = max(0, (page - 1) * page_size)
    try:
        total = cx().execute(f"SELECT count(*) FROM read_parquet(?) WHERE {where}", [NOMES_PARQUET] + params).fetchone()[0]
        ordem = "razao_social"
        if score_parts:
            ordem = "(" + " + ".join(score_parts) + ") DESC, razao_social"
        rows = cx().execute(
            f"""SELECT cnpj, razao_social, nome_fantasia, uf, municipio, situacao_cadastral
                FROM read_parquet(?) WHERE {where}
                ORDER BY {ordem} LIMIT ? OFFSET ?""",
            [NOMES_PARQUET] + params + score_params + [page_size, offset],
        ).fetchall()
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=str(e))
    results = [
        {"cnpj": r[0], "razao_social": r[1], "nome_fantasia": r[2], "uf": r[3],
         "municipio": r[4], "situacao_cadastral": r[5]}
        for r in rows
    ]
    pages = max(1, (total + page_size - 1) // page_size)
    return {"results": results, "total": total, "page": page, "pages": pages}



@app.get("/api/pessoa")
def buscar_pessoa(nome: str = "", cpf: str = "", uf: str = "", municipio: str = "", page_size: int = 20):
    """Busca por pessoa física (sócio): nome, CPF (parcial) e localização da empresa.

    A base pública da Receita NÃO traz CPF completo — apenas 6 dígitos centrais
    (ex: ***345856**). Por isso a busca por CPF usa os dígitos disponíveis.
    """
    if not os.path.exists(SOCIORS_PARQUET) or not os.path.exists(NOMES_PARQUET):
        raise HTTPException(503, "Índice de sócios não disponível.")
    if len(nome.strip()) < 3 and len(re.sub(r"\D", "", cpf)) < 4:
        raise HTTPException(400, "Informe o nome (mín. 3 caracteres) ou os dígitos do CPF.")

    conds, params = [], []
    if nome.strip():
        conds.append("upper(strip_accents(nome_socio)) LIKE upper(strip_accents(?))")
        params.append(f"%{nome.strip().upper()}%")
    digits = re.sub(r"\D", "", cpf)
    if digits:
        conds.append("cnpj_cpf_socio LIKE ?")
        params.append(f"%{digits}%")
    sql = f"""SELECT cnpj_basico, nome_socio, cnpj_cpf_socio, qualificacao_socio, data_entrada_sociedade
              FROM read_parquet(?) WHERE {' AND '.join(conds)} LIMIT 100"""
    try:
        socios = cx().execute(sql, [SOCIORS_PARQUET] + params).fetchall()
    except Exception as e:
        raise HTTPException(500, str(e))
    if not socios:
        return {"results": [], "total": 0, "observacao": "CPF mascarado na base pública da Receita"}

    bases = sorted(set(r[0] for r in socios))
    eco, eparams = [], []
    if uf.strip():
        eco.append("uf = ?"); eparams.append(uf.strip().upper())
    if municipio.strip():
        eco.append("upper(strip_accents(municipio)) LIKE upper(strip_accents(?))")
        eparams.append(f"%{municipio.strip().upper()}%")
    where_e = (" AND " + " AND ".join(eco)) if eco else ""
    limit = max(1, min(page_size, 100))
    sql_e = f"""SELECT cnpj[1:8] AS base, cnpj, razao_social, uf, municipio
                FROM read_parquet(?) WHERE cnpj[1:8] IN ({','.join('?' for _ in bases)}){where_e} LIMIT ?"""
    try:
        empresas = cx().execute(sql_e, [NOMES_PARQUET] + bases + eparams + [limit]).fetchall()
    except Exception as e:
        raise HTTPException(500, str(e))
    por_base: dict = {}
    for e in empresas:
        por_base.setdefault(e[0], []).append({"cnpj": e[1], "razao_social": e[2], "uf": e[3], "municipio": e[4]})
    results = [
        {"nome": r[1], "cpf_mascarado": r[2], "qualificacao": r[3],
         "data_entrada": str(r[4]) if r[4] else None,
         "empresas": por_base.get(r[0], [])}
        for r in socios[:limit]
    ]
    return {"results": results, "total": len(socios), "observacao": "CPF mascarado na base pública da Receita"}

@app.get("/info")
def info():
    shards = len(glob.glob(os.path.join(SHARDS_DIR, "*.ndjson")))
    index_ok = os.path.exists(NOMES_PARQUET)
    return {"servico": "consulta-cnpj", "shards": shards, "indice_nomes": index_ok}


# ── Lookups (CNAEs / Municípios) ─────────────────────────────────────────────
@app.get("/api/cnaes")
def api_cnaes():
    if os.path.exists(CNAES_PARQUET):
        rows = cx().execute("SELECT codigo, descricao FROM read_parquet(?) ORDER BY codigo", [CNAES_PARQUET]).fetchall()
        return [{"codigo": r[0], "descricao": r[1]} for r in rows]
    rows = cx().execute(
        """SELECT DISTINCT cn.codigo, cn.descricao
           FROM (SELECT unnest(cnaes) AS cn FROM read_json(? , format='newline_delimited', ignore_errors=true)) t
           WHERE cn.codigo IS NOT NULL""",
        [os.path.join(SHARDS_DIR, "*.ndjson")],
    ).fetchall()
    return [{"codigo": r[0], "descricao": r[1]} for r in sorted(rows)]


@app.get("/api/municipios")
def api_municipios():
    rows = cx().execute(
        """SELECT DISTINCT codigo_municipio, municipio
           FROM read_parquet(?) WHERE codigo_municipio IS NOT NULL""",
        [NOMES_PARQUET],
    ).fetchall()
    return [{"codigo": r[0], "nome": r[1]} for r in sorted(rows, key=lambda x: (x[1] or ""))]


# ── Exportação (CSV / Excel) ─────────────────────────────────────────────────
@app.get("/api/export")
def api_export_csv(nome: str = "", uf: str = "", municipio: str = "", situacao: str = "", page_size: int = 100000):
    data = search_all(nome=nome, uf=uf, municipio=municipio, situacao=situacao, page=1, page_size=page_size)
    import csv
    import io
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["cnpj", "razao_social", "nome_fantasia", "uf", "municipio", "situacao_cadastral"])
    for r in data["results"]:
        w.writerow([r["cnpj"], r["razao_social"], r["nome_fantasia"], r["uf"], r["municipio"], r["situacao_cadastral"]])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=cnpj.csv"})


@app.get("/api/export/excel")
def api_export_excel(nome: str = "", uf: str = "", municipio: str = "", situacao: str = "", page_size: int = 20000):
    from openpyxl import Workbook
    data = search_all(nome=nome, uf=uf, municipio=municipio, situacao=situacao, page=1, page_size=page_size)
    wb = Workbook()
    ws = wb.active
    ws.append(["cnpj", "razao_social", "nome_fantasia", "uf", "municipio", "situacao_cadastral"])
    for r in data["results"]:
        ws.append([r["cnpj"], r["razao_social"], r["nome_fantasia"], r["uf"], r["municipio"], r["situacao_cadastral"]])
    out = "/tmp/cnpj_export.xlsx"
    wb.save(out)
    with open(out, "rb") as f:
        content = f.read()
    return StreamingResponse(iter([content]), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                             headers={"Content-Disposition": "attachment; filename=cnpj.xlsx"})


if os.path.isdir(STATIC_DIR):
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
