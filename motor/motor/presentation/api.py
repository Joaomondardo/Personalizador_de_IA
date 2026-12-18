"""Rotas HTTP do motor: `POST /v1/executar`, `POST /v1/consultar-base` e `GET /saude` (só rede interna)."""

from __future__ import annotations

import hmac
import re
import uuid
from typing import Any, Awaitable, Callable

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from ..application.consultar_base import ConsultarBase
from ..application.executar_agente import ExecutarAgente
from .esquemas import CorpoConsultarBase, CorpoExecutar, saida_consulta_para_json, saida_para_json

PREFIXO_PROTEGIDO = "/v1/"
PREFIXO_BEARER = "bearer "
_REQUEST_ID_VALIDO = re.compile(r"^[A-Za-z0-9._:\-]{1,128}$")


def token_confere(cabecalho: str | None, token_esperado: str) -> bool:
    """Compara o token de serviço em tempo constante."""
    if not cabecalho or not cabecalho.lower().startswith(PREFIXO_BEARER):
        return False
    recebido = cabecalho[len(PREFIXO_BEARER) :].strip()
    return hmac.compare_digest(recebido.encode("utf-8"), token_esperado.encode("utf-8"))


def ler_request_id(request: Request) -> str:
    """Usa o `X-Request-Id` recebido quando é um identificador simples; senão gera um novo."""
    recebido = request.headers.get("x-request-id", "")
    return recebido if _REQUEST_ID_VALIDO.match(recebido) else uuid.uuid4().hex


def criar_api(*, caso_de_uso: ExecutarAgente, consulta_base: ConsultarBase, token_servico: str, modo_motor: str) -> FastAPI:
    api = FastAPI(title="Motor de execução", docs_url=None, redoc_url=None, openapi_url=None)

    @api.middleware("http")
    async def exigir_token(request: Request, seguir: Callable[[Request], Awaitable[Any]]) -> Any:
        # A checagem vem antes de qualquer leitura do corpo: sem token válido, nada é processado.
        if request.url.path.startswith(PREFIXO_PROTEGIDO):
            if not token_confere(request.headers.get("authorization"), token_servico):
                return JSONResponse(status_code=401, content={"erro": "token de serviço ausente ou inválido"})
        return await seguir(request)

    @api.exception_handler(RequestValidationError)
    async def corpo_invalido(_request: Request, erro: RequestValidationError) -> JSONResponse:
        # Só campo e tipo do erro: o valor recebido não é devolvido nem registrado.
        erros = [{"campo": ".".join(str(p) for p in e.get("loc", ())), "erro": e.get("type", "")} for e in erro.errors()]
        return JSONResponse(status_code=422, content={"erro": "corpo inválido", "campos": erros})

    @api.get("/saude")
    def saude() -> dict[str, str]:
        return {"status": "ok", "modo": modo_motor}

    # Rota síncrona: o FastAPI a executa em thread própria, fora do laço de eventos.
    @api.post("/v1/executar")
    def executar(corpo: CorpoExecutar, request: Request) -> dict[str, Any]:
        saida = caso_de_uso.executar(corpo.para_dominio(), ler_request_id(request))
        return saida_para_json(saida)

    # Consulta de teste da base (chat "Testar base" do painel). Mesma autenticação, mesmo 422 sem eco do valor; nunca exposta à internet.
    @api.post("/v1/consultar-base")
    def consultar_base(corpo: CorpoConsultarBase, request: Request) -> dict[str, Any]:
        return saida_consulta_para_json(consulta_base.consultar(corpo.para_dominio(), ler_request_id(request)))

    return api
