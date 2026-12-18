"""Fixtures dos testes do motor.

Os testes rodam em modo demonstração, sem chave de API e sem rede externa. Os dados são inseridos
no Postgres real com o usuário dono (`DATABASE_URL_DONO`), com identificadores únicos por execução,
e apagados no final. O gateway de ações é um servidor HTTP falso local.
"""

from __future__ import annotations

import datetime as dt
import io
import json
import logging
import os
import sys
import threading
import uuid
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable, Iterator

import psycopg
import pytest
from dotenv import dotenv_values
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb
from trava_banco import exigir_banco_de_teste_local

RAIZ_MOTOR = Path(__file__).resolve().parents[1]
RAIZ_REPOSITORIO = RAIZ_MOTOR.parent
sys.path.insert(0, str(RAIZ_MOTOR))

from motor.composicao import Motor, montar_motor  # noqa: E402
from motor.domain.embedding_demo import MODELO_DEMO, embedding_demo  # noqa: E402
from motor.infrastructure.configuracao import Configuracao, ler_chave_credenciais  # noqa: E402
from motor.infrastructure.logs import NOME_LOGGER, FormatadorJson  # noqa: E402

AGORA = dt.datetime.now(dt.timezone.utc)
TOKEN_MOTOR = "token-de-teste-do-motor"
TOKEN_GATEWAY = "token-de-teste-do-gateway"
TODAS_HABILIDADES = [
    "consultar_base",
    "consultar_contato",
    "interpretar_datas",
]

TEXTO_HORARIO = "Nosso horário de atendimento é de segunda a sexta, das 8h às 18h."
TEXTO_PRAZO = "O prazo de entrega para a região Sul é de 5 dias úteis."
TEXTO_PROMOCAO = "A promoção de inverno oferece 20% de desconto em casacos."
TEXTO_OUTRO_TENANT = "A garantia estendida do concorrente cobre 3 anos de uso."
DOCUMENTO_HORARIO = "Horários da loja.pdf"
PERGUNTA_FAQ = "Qual o prazo de entrega?"


class AmbienteOculto(dict):
    """Variáveis do .env. O repr não mostra valores, para segredos não saírem no relatório do pytest."""

    def __repr__(self) -> str:
        return f"<ambiente com {len(self)} variáveis>"


@pytest.fixture(scope="session")
def ambiente() -> dict[str, str]:
    valores = AmbienteOculto({k: v for k, v in dotenv_values(RAIZ_REPOSITORIO / ".env").items() if v})
    for nome in ("DATABASE_URL_DONO", "MOTOR_DATABASE_URL", "CHAVE_CREDENCIAIS"):
        assert valores.get(nome), f"{nome} ausente no .env da raiz do repositório"
    exigir_banco_de_teste_local({**valores, **os.environ})  # só o banco local de desenvolvimento
    return valores


# ---------- gateway falso ----------


@dataclass
class GatewayFalso:
    url: str
    pedidos: list[dict[str, Any]] = field(default_factory=list)
    comportamento: str = "sucesso"  # sucesso | recusa | erro_http | falha_apos_despedida

    def limpar(self) -> None:
        self.pedidos.clear()
        self.comportamento = "sucesso"


@pytest.fixture(scope="session")
def gateway() -> Iterator[GatewayFalso]:
    estado = GatewayFalso(url="")

    class Tratador(BaseHTTPRequestHandler):
        def do_POST(self) -> None:  # noqa: N802 (nome exigido pela biblioteca)
            corpo = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            estado.pedidos.append(
                {
                    "corpo": corpo,
                    "authorization": self.headers.get("Authorization"),
                    "request_id": self.headers.get("X-Request-Id"),
                }
            )
            if self.headers.get("Authorization") != f"Bearer {TOKEN_GATEWAY}":
                return self._responder(401, {"erro": "token"})
            if estado.comportamento == "erro_http":
                return self._responder(500, {"erro": "falha"})
            if estado.comportamento == "falha_apos_despedida":
                # Encerramento que falhou depois de a despedida já ter saído para o contato (o gateway repetiu em silêncio e desistiu).
                return self._responder(
                    200,
                    {"sucesso": False, "simulada": False, "detalhe": "Ação não confirmada: O Uppchannel não respondeu a tempo ao transferir.",
                     "dados": None, "despedida_enviada": True},
                )
            if estado.comportamento == "recusa":
                return self._responder(
                    200,
                    {"sucesso": False, "simulada": corpo["modo"] == "teste",
                     "detalhe": "Equipe de destino indisponível.", "dados": None},
                )
            dados = None
            if corpo["acao"] == "consultar_contato":
                dados = {"nome": "Contato do Gateway", "telefone": "+55 11 95555-0000"}
            self._responder(
                200,
                {"sucesso": True, "simulada": corpo["modo"] == "teste",
                 "detalhe": f"{corpo['acao']} registrada", "dados": dados},
            )

        def _responder(self, status: int, corpo: dict[str, Any]) -> None:
            dados = json.dumps(corpo).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(dados)))
            self.end_headers()
            self.wfile.write(dados)

        def log_message(self, *args: Any) -> None:  # silencia o log do servidor falso
            return

    servidor = ThreadingHTTPServer(("127.0.0.1", 0), Tratador)
    estado.url = f"http://127.0.0.1:{servidor.server_address[1]}/internal/acoes"
    thread = threading.Thread(target=servidor.serve_forever, daemon=True)
    thread.start()
    yield estado
    servidor.shutdown()
    servidor.server_close()


@pytest.fixture(autouse=True)
def _gateway_limpo(gateway: GatewayFalso) -> Iterator[None]:
    gateway.limpar()
    yield


# ---------- dados no banco ----------


def _novo() -> str:
    return str(uuid.uuid4())


class Cenario:
    """Dados de duas empresas (A e B) criados para esta execução dos testes."""

    def __init__(self, conexao: psycopg.Connection[Any]) -> None:
        self._conexao = conexao
        self._criados: list[tuple[str, str, str]] = []  # (tabela, coluna, id)
        self._numero_versao = 0
        self.marca = uuid.uuid4().hex[:10]

        self.tenant_a = self._tenant("A")
        self.tenant_b = self._tenant("B")
        self.perfil = self._perfil()
        self.agente_a1 = self._agente(self.tenant_a, "Agente A1")
        self.agente_a2 = self._agente(self.tenant_a, "Agente A2")
        self.agente_b1 = self._agente(self.tenant_b, "Agente B1")

        base_a = self._base(self.tenant_a)
        self.revisao_1 = self._revisao(base_a, self.tenant_a, 1)
        self.revisao_2 = self._revisao(base_a, self.tenant_a, 2)
        documento = self._item(base_a, self.tenant_a, "DOCUMENTO", titulo=DOCUMENTO_HORARIO, texto=TEXTO_HORARIO)
        faq = self._item(base_a, self.tenant_a, "FAQ", titulo="FAQ prazo", pergunta=PERGUNTA_FAQ, texto=TEXTO_PRAZO)
        promocao = self._item(base_a, self.tenant_a, "DOCUMENTO", titulo="Promoções.txt", texto=TEXTO_PROMOCAO)
        self._vincular(self.revisao_1, documento, self.tenant_a)
        self._vincular(self.revisao_1, faq, self.tenant_a)
        # A promoção só existe na revisão 2: não pode aparecer para um snapshot que lista só a revisão 1.
        self._vincular(self.revisao_2, documento, self.tenant_a)
        self._vincular(self.revisao_2, promocao, self.tenant_a)

        base_b = self._base(self.tenant_b)
        self.revisao_b = self._revisao(base_b, self.tenant_b, 1)
        item_b = self._item(base_b, self.tenant_b, "DOCUMENTO", titulo="Garantia.pdf", texto=TEXTO_OUTRO_TENANT)
        self._vincular(self.revisao_b, item_b, self.tenant_b)

    # ----- inserções -----

    def _inserir(self, tabela: str, valores: dict[str, Any], chave: str = "id") -> None:
        colunas = ", ".join(valores)
        marcadores = ", ".join(["%s"] * len(valores))
        self._conexao.execute(f"INSERT INTO public.{tabela} ({colunas}) VALUES ({marcadores})", list(valores.values()))
        if chave in valores:
            self._criados.append((tabela, chave, valores[chave]))

    def _tenant(self, letra: str) -> str:
        id_ = _novo()
        self._inserir("tenants", {"id": id_, "company": f"teste-motor-{self.marca}-{letra}",
                                  "nome": f"Empresa {letra} (teste do motor)", "atualizado_em": AGORA})
        return id_

    def _perfil(self) -> str:
        id_ = _novo()
        vazio = Jsonb({})
        self._inserir("agent_profiles", {"id": id_, "nome": f"Perfil teste {self.marca}", "funcao": "Atender",
                                         "regras_protegidas": Jsonb([]), "padroes": vazio, "permissoes": vazio,
                                         "habilidades": Jsonb([]), "limites": vazio, "atualizado_em": AGORA})
        return id_

    def _agente(self, tenant_id: str, nome: str) -> str:
        id_ = _novo()
        self._inserir("agents", {"id": id_, "tenant_id": tenant_id, "profile_id": self.perfil, "nome": nome,
                                 "rascunho": Jsonb({}), "rascunho_hash": "teste", "criado_por_id": _novo(),
                                 "atualizado_em": AGORA})
        return id_

    def _base(self, tenant_id: str) -> str:
        id_ = _novo()
        self._inserir("knowledge_bases", {"id": id_, "tenant_id": tenant_id, "nome": "Base de teste",
                                          "atualizado_em": AGORA})
        return id_

    def _revisao(self, base_id: str, tenant_id: str, numero: int, modelo_embedding: str = MODELO_DEMO) -> str:
        id_ = _novo()
        self._inserir("knowledge_revisions", {"id": id_, "base_id": base_id, "tenant_id": tenant_id,
                                              "numero": numero, "modelo_embedding": modelo_embedding, "autor_id": _novo()})
        return id_

    def nova_revisao(self, *, tenant_id: str | None = None, modelo_embedding: str = MODELO_DEMO,
                     itens: tuple[tuple[str, str], ...] = ()) -> str:
        """Base nova com uma revisão e os itens `(titulo, texto)` (DOCUMENTO, prontos). Devolve o id da revisão."""
        tenant = tenant_id or self.tenant_a
        base = self._base(tenant)
        revisao = self._revisao(base, tenant, 1, modelo_embedding)
        for titulo, texto in itens:
            self._vincular(revisao, self._item(base, tenant, "DOCUMENTO", titulo=titulo, texto=texto), tenant)
        return revisao

    def _item(self, base_id: str, tenant_id: str, tipo: str, *, titulo: str, texto: str, pergunta: str = "") -> str:
        id_ = _novo()
        self._conexao.execute(
            "INSERT INTO public.knowledge_items (id, base_id, tenant_id, item_logico_id, tipo, titulo, pergunta, status)"
            ' VALUES (%s, %s, %s, %s, %s::"TipoItem", %s, %s, \'PRONTO\')',
            (id_, base_id, tenant_id, _novo(), tipo, titulo, pergunta),
        )
        self._criados.append(("knowledge_items", "id", id_))
        trecho = _novo()
        vetor = "[" + ",".join(repr(v) for v in embedding_demo(texto)) + "]"
        self._conexao.execute(
            "INSERT INTO public.knowledge_chunks (id, item_id, tenant_id, ordem, texto, embedding)"
            " VALUES (%s, %s, %s, 0, %s, %s::vector)",
            (trecho, id_, tenant_id, texto, vetor),
        )
        self._criados.append(("knowledge_chunks", "id", trecho))
        return id_

    def _vincular(self, revisao_id: str, item_id: str, tenant_id: str) -> None:
        self._inserir("knowledge_revision_items", {"revisao_id": revisao_id, "item_id": item_id,
                                                   "tenant_id": tenant_id}, chave="revisao_id")

    def provedor(self, *, tipo: str = "openai", ativo: bool = True, credencial: str | None = None,
                 tenant_id: str | None = None) -> str:
        id_ = _novo()
        self._inserir("providers", {"id": id_, "nome": f"Provedor teste {self.marca}", "tipo": tipo, "ativo": ativo,
                                    "credencial_cifrada": credencial, "modelos": Jsonb([]), "atualizado_em": AGORA,
                                    "tenant_id": tenant_id})
        return id_

    def manifesto(self, **mudancas: Any) -> dict[str, Any]:
        base: dict[str, Any] = {
            "versao_contrato": 1,
            "provedor_id": None,
            "provedor_tipo": "demonstracao",
            "modelo": "modelo-de-teste",
            "esforco": None,
            "temperatura": None,
            "formatacao": None,
            "teto_tokens": None,
            "tempo_limite_s": 30,
            "habilidades": list(TODAS_HABILIDADES),
            "revisoes_base": [self.revisao_1],
            "fuso": "America/Sao_Paulo",
        }
        base.update(mudancas)
        return base

    def snapshot(self, modo: str, *, tenant_id: str | None = None, agente_id: str | None = None,
                 prompt: str = "PROMPT-COMPILADO-SECRETO: você é um agente de teste.", **manifesto: Any) -> str:
        """Cria uma versão publicada (`producao`) ou um snapshot de teste (`teste`)."""
        id_ = _novo()
        tenant = tenant_id or self.tenant_a
        agente = agente_id or self.agente_a1
        execucao = Jsonb(self.manifesto(**manifesto))
        if modo == "producao":
            self._numero_versao += 1
            self._inserir("agent_versions", {"id": id_, "agent_id": agente, "tenant_id": tenant,
                                             "numero": self._numero_versao, "config": Jsonb({}),
                                             "prompt_compilado": prompt, "execucao": execucao, "hash": _novo(),
                                             "nota": "teste", "autor_id": _novo(), "autor_nome": "Teste"})
        else:
            self._inserir("test_snapshots", {"id": id_, "agent_id": agente, "tenant_id": tenant, "hash": _novo(),
                                             "config": Jsonb({}), "prompt_compilado": prompt, "execucao": execucao})
        return id_

    # ----- limpeza -----

    def limpar(self) -> None:
        # Há triggers de imutabilidade e chaves estrangeiras: a limpeza roda com eles desligados na sessão do dono.
        self._conexao.execute("SET session_replication_role = replica")
        for tabela, coluna, id_ in reversed(self._criados):
            self._conexao.execute(f"DELETE FROM public.{tabela} WHERE {coluna} = %s", (id_,))
        existe = self._conexao.execute("SELECT to_regclass('motor.checkpoints') IS NOT NULL").fetchone()[0]
        if existe:
            for tenant in (self.tenant_a, self.tenant_b):
                for tabela in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
                    self._conexao.execute(f"DELETE FROM motor.{tabela} WHERE thread_id LIKE %s", (f"%:{tenant}:%",))
        if self._conexao.execute("SELECT to_regclass('motor.threads_atividade') IS NOT NULL").fetchone()[0]:
            for tenant in (self.tenant_a, self.tenant_b):
                self._conexao.execute("DELETE FROM motor.threads_atividade WHERE tenant_id = %s", (tenant,))
        self._conexao.execute("SET session_replication_role = DEFAULT")


@pytest.fixture(scope="session")
def cenario(ambiente: dict[str, str]) -> Iterator[Cenario]:
    with psycopg.connect(ambiente["DATABASE_URL_DONO"], autocommit=True) as conexao:
        dados = Cenario(conexao)
        try:
            yield dados
        finally:
            dados.limpar()


# ---------- motor ----------


def configuracao_de_teste(ambiente: dict[str, str], gateway_url: str, *, modo: str = "demonstracao",
                          memoria: str = "memoria") -> Configuracao:
    return Configuracao(
        modo=modo,
        memoria=memoria,
        porta=0,
        token_servico=TOKEN_MOTOR,
        database_url=ambiente["MOTOR_DATABASE_URL"],
        chave_credenciais=ler_chave_credenciais(ambiente["CHAVE_CREDENCIAIS"]),
        gateway_url=gateway_url,
        gateway_token=TOKEN_GATEWAY,
    )


@dataclass
class MotorDeTeste:
    motor: Motor
    cliente: TestClient

    def executar(self, corpo: dict[str, Any], *, request_id: str = "req-teste", token: str | None = TOKEN_MOTOR) -> Any:
        cabecalhos = {"X-Request-Id": request_id}
        if token is not None:
            cabecalhos["Authorization"] = f"Bearer {token}"
        return self.cliente.post("/v1/executar", json=corpo, headers=cabecalhos)

    def consultar_base(self, corpo: dict[str, Any], *, request_id: str = "req-teste", token: str | None = TOKEN_MOTOR) -> Any:
        cabecalhos = {"X-Request-Id": request_id}
        if token is not None:
            cabecalhos["Authorization"] = f"Bearer {token}"
        return self.cliente.post("/v1/consultar-base", json=corpo, headers=cabecalhos)

    def ok(self, corpo: dict[str, Any], **kwargs: Any) -> dict[str, Any]:
        resposta = self.executar(corpo, **kwargs)
        assert resposta.status_code == 200, resposta.text
        return resposta.json()


@pytest.fixture
def criar_motor(ambiente: dict[str, str], gateway: GatewayFalso) -> Iterator[Callable[..., MotorDeTeste]]:
    abertos: list[Motor] = []

    def criar(**opcoes: Any) -> MotorDeTeste:
        fabricas = opcoes.pop("fabricas", None)
        gateway_proprio = opcoes.pop("gateway", None)
        formatador = opcoes.pop("formatador", None)
        responder_base = opcoes.pop("responder_base", None)
        prazo_formatador_s = opcoes.pop("prazo_formatador_s", None)
        config = configuracao_de_teste(ambiente, gateway.url, **opcoes)
        motor = montar_motor(config, fabricas=fabricas, gateway=gateway_proprio, formatador=formatador, responder_base=responder_base, prazo_formatador_s=prazo_formatador_s)
        abertos.append(motor)
        return MotorDeTeste(motor=motor, cliente=TestClient(motor.api))

    yield criar
    for motor in abertos:
        motor.fechar()


@pytest.fixture
def motor(criar_motor: Callable[..., MotorDeTeste]) -> MotorDeTeste:
    """Motor em modo demonstração, com memória local."""
    return criar_motor()


@pytest.fixture
def corpo(cenario: Cenario) -> Callable[..., dict[str, Any]]:
    def montar(snapshot_id: str, mensagem: str, *, modo: str = "teste", conversa_id: str | None = None,
               **mudancas: Any) -> dict[str, Any]:
        dados: dict[str, Any] = {
            "tenant_id": cenario.tenant_a,
            "agente_id": cenario.agente_a1,
            "snapshot_id": snapshot_id,
            "modo": modo,
            "conversa_id": conversa_id or f"conversa-{uuid.uuid4().hex}",
            "mensagem": mensagem,
            "contato": {"nome": "Fulana de Teste", "telefone": "+55 11 98888-7777"},
        }
        dados.update(mudancas)
        return dados

    return montar


@pytest.fixture
def log_capturado() -> Iterator[io.StringIO]:
    """Captura as linhas de log exatamente como o motor as escreve (formato JSON)."""
    destino = io.StringIO()
    manipulador = logging.StreamHandler(destino)
    manipulador.setFormatter(FormatadorJson())
    logger = logging.getLogger(NOME_LOGGER)
    logger.addHandler(manipulador)
    yield destino
    logger.removeHandler(manipulador)
