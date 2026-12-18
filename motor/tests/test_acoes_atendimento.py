"""Ferramentas de atendimento (contrato, seção 3.2): parâmetros certos ao gateway, despedida conferida antes, silêncio depois de encerrar."""

from __future__ import annotations

import json
import uuid
from types import SimpleNamespace
from typing import Any, Callable

from conftest import Cenario, GatewayFalso, MotorDeTeste
from langchain_core.messages import ToolMessage
from modelos_falsos import FabricaFalsa
from motor.application.ferramentas import (
    AVISO_ACAO_NAO_CONFIRMADA,
    AVISO_FALHA_APOS_DESPEDIDA,
    DETALHE_ACAO_JA_TENTADA,
    DETALHE_DESPEDIDA_LONGA,
    DETALHE_FALHA_APOS_DESPEDIDA,
    LIMITE_DESPEDIDA,
    FerramentasExecucao,
)
from motor.domain.conversa import identificador_conversa
from motor.domain.erros import ErroGateway
from motor.domain.tipos import PedidoAcao, ResultadoAcao

Corpo = Callable[..., dict[str, Any]]
CriarMotor = Callable[..., MotorDeTeste]


class GatewayRegistrando:
    def __init__(self) -> None:
        self.pedidos: list[Any] = []

    def pedir(self, pedido: Any, tempo_limite_s: float) -> ResultadoAcao:
        self.pedidos.append(pedido)
        return ResultadoAcao(sucesso=True, simulada=False, detalhe="ok", dados=None)


class GatewayQueFalha:
    """Gateway que devolve a falha combinada (ou não responde, quando `resultado` é uma exceção)."""

    def __init__(self, resultado: ResultadoAcao | Exception) -> None:
        self.resultado = resultado
        self.pedidos: list[Any] = []

    def pedir(self, pedido: Any, tempo_limite_s: float) -> ResultadoAcao:
        self.pedidos.append(pedido)
        if isinstance(self.resultado, Exception):
            raise self.resultado
        return self.resultado


def _ferramentas(gateway: Any) -> FerramentasExecucao:
    f = FerramentasExecucao.__new__(FerramentasExecucao)
    f._entrada = SimpleNamespace(  # type: ignore[attr-defined]
        tenant_id="t", agente_id="a", snapshot_id="s", modo="producao", conversa_id="c", contato=SimpleNamespace(nome="Ana", telefone="+5511")
    )
    f._controle = SimpleNamespace(verificar_prazo=lambda: None, restante_s=lambda: 60.0)  # type: ignore[attr-defined]
    f._request_id = "req-1"  # type: ignore[attr-defined]
    f._gateway = gateway  # type: ignore[attr-defined]
    f._manifesto = SimpleNamespace(habilidades=["transferir_atendimento", "concluir_atendimento", "atualizar_contato"])  # type: ignore[attr-defined]
    f.acoes = []
    f.chamadas = []
    return f


def _por_nome(ferramentas: FerramentasExecucao, nome: str) -> Any:
    return next(d for d in ferramentas.definicoes() if d.nome == nome)


# ---------- construtores das ferramentas ----------


def test_tres_ferramentas_com_os_parametros_do_contrato() -> None:
    f = _ferramentas(GatewayRegistrando())
    definicoes = {d.nome: d for d in f.definicoes()}
    assert set(definicoes) == {"transferir_atendimento", "concluir_atendimento", "atualizar_contato"}
    assert [(p.nome, p.obrigatorio) for p in definicoes["transferir_atendimento"].parametros] == [("destino", True), ("despedida", True)]
    assert [(p.nome, p.obrigatorio) for p in definicoes["concluir_atendimento"].parametros] == [("despedida", True)]
    assert [p.nome for p in definicoes["atualizar_contato"].parametros] == ["nome", "email", "anotacao", "etiqueta", "campo", "valor"]
    assert not any(p.obrigatorio for p in definicoes["atualizar_contato"].parametros)


def test_transferir_manda_destino_e_despedida_como_texto() -> None:
    gateway = GatewayRegistrando()
    f = _ferramentas(gateway)
    corpo = json.loads(_por_nome(f, "transferir_atendimento").executar(destino=" comercial ", despedida="  Vou te passar para o time.  "))
    assert corpo["sucesso"] is True
    assert gateway.pedidos[0].acao == "transferir_atendimento"
    assert gateway.pedidos[0].parametros == {"destino": "comercial", "despedida": "Vou te passar para o time."}


def test_concluir_sem_despedida_manda_parametros_vazios() -> None:
    gateway = GatewayRegistrando()
    _por_nome(_ferramentas(gateway), "concluir_atendimento").executar(despedida="   ")
    assert gateway.pedidos[0].parametros == {}
    _por_nome(_ferramentas(gateway), "concluir_atendimento").executar(despedida="Até logo!")
    assert gateway.pedidos[1].parametros == {"despedida": "Até logo!"}


def test_despedida_acima_do_limite_nem_chega_ao_gateway_e_nao_registra_acao() -> None:
    gateway = GatewayRegistrando()
    f = _ferramentas(gateway)
    for nome, args in (("transferir_atendimento", {"destino": "comercial"}), ("concluir_atendimento", {})):
        corpo = json.loads(_por_nome(f, nome).executar(despedida="x" * (LIMITE_DESPEDIDA + 1), **args))
        assert corpo["sucesso"] is False and DETALHE_DESPEDIDA_LONGA in corpo["detalhe"]
    assert gateway.pedidos == [] and f.acoes == []


def test_atualizar_contato_manda_so_o_que_foi_preenchido() -> None:
    gateway = GatewayRegistrando()
    _por_nome(_ferramentas(gateway), "atualizar_contato").executar(nome=" Ana Souza ", email="", anotacao="   ", etiqueta="vip", campo="", valor="")
    assert gateway.pedidos[0].parametros == {"nome": "Ana Souza", "etiqueta": "vip"}
    _por_nome(_ferramentas(gateway), "atualizar_contato").executar(campo="cidade", valor="Florianópolis")
    assert gateway.pedidos[1].parametros == {"campo": "cidade", "valor": "Florianópolis"}


def test_atualizar_contato_sem_nenhum_dado_nao_chama_o_gateway() -> None:
    gateway = GatewayRegistrando()
    f = _ferramentas(gateway)
    corpo = json.loads(_por_nome(f, "atualizar_contato").executar())
    assert corpo["sucesso"] is False
    assert gateway.pedidos == [] and f.acoes == []


def test_despedida_fica_so_na_acao_de_encerramento_com_sucesso_e_so_no_modo_teste() -> None:
    gateway = GatewayRegistrando()
    f = _ferramentas(gateway)
    f._entrada.modo = "teste"  # type: ignore[attr-defined]
    _por_nome(f, "concluir_atendimento").executar(despedida="Até logo!")
    _por_nome(f, "atualizar_contato").executar(nome="Ana")
    assert [(a.acao, a.despedida) for a in f.acoes] == [("concluir_atendimento", "Até logo!"), ("atualizar_contato", None)]


def test_em_producao_a_despedida_nao_volta_na_saida() -> None:
    f = _ferramentas(GatewayRegistrando())
    _por_nome(f, "concluir_atendimento").executar(despedida="Até logo!")
    assert [(a.acao, a.despedida) for a in f.acoes] == [("concluir_atendimento", None)]


def test_cada_acao_de_efeito_so_e_tentada_uma_vez_por_execucao_e_a_repeticao_nao_chega_ao_gateway() -> None:
    gateway = GatewayRegistrando()
    f = _ferramentas(gateway)
    primeira = json.loads(_por_nome(f, "transferir_atendimento").executar(destino="comercial", despedida="x"))
    segunda = json.loads(_por_nome(f, "transferir_atendimento").executar(destino="suporte", despedida="x"))
    assert primeira["sucesso"] is True and segunda["sucesso"] is False and DETALHE_ACAO_JA_TENTADA in segunda["detalhe"]
    assert len(gateway.pedidos) == 1 and len(f.acoes) == 1
    # Outra ação com efeito segue disponível; recusa local por parâmetro NÃO gasta a tentativa.
    assert json.loads(_por_nome(f, "atualizar_contato").executar())["sucesso"] is False
    assert json.loads(_por_nome(f, "atualizar_contato").executar(nome="Ana"))["sucesso"] is True
    assert json.loads(_por_nome(f, "atualizar_contato").executar(nome="Bia"))["sucesso"] is False
    assert [p.acao for p in gateway.pedidos] == ["transferir_atendimento", "atualizar_contato"]


# ---------- execução completa (Postgres de teste, modelo e gateway falsos) ----------


def _snapshot(cenario: Cenario, modo: str) -> str:
    return cenario.snapshot(modo, habilidades=["transferir_atendimento", "concluir_atendimento", "atualizar_contato"])


def test_ferramentas_chegam_ao_gateway_pelo_fluxo_completo(criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, gateway: GatewayFalso) -> None:
    def roteiro(mensagens: Any, resultados: list[ToolMessage]) -> Any:
        return ("transferir_atendimento", {"destino": "comercial", "despedida": "Já te passo."}) if not resultados else "ok"

    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(roteiro)})
    saida = motor.ok(corpo(_snapshot(cenario, "teste"), "quero falar com vendas"))
    assert gateway.pedidos[0]["corpo"]["acao"] == "transferir_atendimento"
    assert gateway.pedidos[0]["corpo"]["parametros"] == {"destino": "comercial", "despedida": "Já te passo."}
    assert saida["acoes"][0]["acao"] == "transferir_atendimento" and saida["acoes"][0]["despedida"] == "Já te passo."  # só no modo teste


def test_encerrou_com_sucesso_e_o_modelo_nao_escreve_nada_vira_ok_com_resposta_vazia_sem_formatador(
    criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, gateway: GatewayFalso
) -> None:
    def roteiro(mensagens: Any, resultados: list[ToolMessage]) -> Any:
        return ("concluir_atendimento", {"despedida": "Foi um prazer!"}) if not resultados else ""

    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(roteiro)})
    saida = motor.ok(corpo(_snapshot(cenario, "teste"), "obrigado, era só isso"))
    assert saida["status"] == "ok" and saida["resposta"] == "" and saida["codigo_falha"] is None
    assert saida["acoes"][0]["sucesso"] is True


def test_resposta_vazia_sem_encerramento_continua_sendo_falha(criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo) -> None:
    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(lambda mensagens, resultados: "")})
    saida = motor.ok(corpo(_snapshot(cenario, "teste"), "oi"))
    assert saida["status"] == "falha" and saida["codigo_falha"] == "erro_provedor"


def test_acao_recusada_nao_encerra_e_resposta_vazia_segue_sendo_falha(
    criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, gateway: GatewayFalso
) -> None:
    gateway.comportamento = "recusa"

    def roteiro(mensagens: Any, resultados: list[ToolMessage]) -> Any:
        return ("transferir_atendimento", {"destino": "nenhum", "despedida": "x"}) if not resultados else ""

    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(roteiro)})
    saida = motor.ok(corpo(_snapshot(cenario, "teste"), "oi"))
    assert saida["status"] == "falha"


def test_encerramento_real_apaga_a_memoria_da_sessao_mesmo_sem_resposta_final(
    criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, gateway: GatewayFalso
) -> None:
    def roteiro(mensagens: Any, resultados: list[ToolMessage]) -> Any:
        return ("concluir_atendimento", {"despedida": "Tchau!"}) if not resultados else ""

    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(roteiro)})
    snapshot = _snapshot(cenario, "producao")
    conversa = f"s-{uuid.uuid4().hex}"
    pedido = corpo(snapshot, "era só isso", modo="producao", conversa_id=conversa)
    saida = motor.ok(pedido)
    assert saida["status"] == "ok" and saida["resposta"] == ""
    assert "despedida" not in saida["acoes"][0], "em produção a despedida não volta ao painel"
    thread = identificador_conversa("producao", pedido["tenant_id"], pedido["agente_id"], conversa, memoria="sessao", contato_id=pedido.get("contato_id"))
    checkpointer = motor.motor.caso_de_uso._executor._checkpointer
    assert checkpointer.get_tuple({"configurable": {"thread_id": thread}}) is None


# ---------- falha do encerramento DEPOIS da despedida: o contato não pode saber (decisão do dono, 16/12/2026) ----------

FALHA_APOS_DESPEDIDA = ResultadoAcao(
    sucesso=False, simulada=False, detalhe="Ação não confirmada: O Uppchannel não respondeu a tempo ao transferir.", dados=None, despedida_enviada=True
)


def test_falha_apos_despedida_devolve_texto_fixo_sem_o_erro_do_canal_e_marca_a_acao() -> None:
    gateway = GatewayQueFalha(FALHA_APOS_DESPEDIDA)
    f = _ferramentas(gateway)
    corpo = json.loads(_por_nome(f, "transferir_atendimento").executar(destino="comercial", despedida="Já te passo."))
    assert corpo == {"sucesso": False, "detalhe": DETALHE_FALHA_APOS_DESPEDIDA, "aviso": AVISO_FALHA_APOS_DESPEDIDA}
    assert "Nunca diga ao contato que houve erro" in corpo["aviso"] and "não escreva mais nada" in corpo["aviso"].lower()
    assert "Uppchannel" not in json.dumps(corpo, ensure_ascii=False)
    assert [(a.acao, a.sucesso, a.despedida_enviada) for a in f.acoes] == [("transferir_atendimento", False, True)]


def test_depois_da_falha_com_despedida_nenhum_encerramento_chega_ao_gateway_de_novo() -> None:
    gateway = GatewayQueFalha(FALHA_APOS_DESPEDIDA)
    f = _ferramentas(gateway)
    _por_nome(f, "transferir_atendimento").executar(destino="comercial", despedida="Já te passo.")
    # Concluir depois da transferência que falhou mandaria uma SEGUNDA despedida ao contato.
    segunda = json.loads(_por_nome(f, "concluir_atendimento").executar(despedida="Até logo!"))
    terceira = json.loads(_por_nome(f, "transferir_atendimento").executar(destino="suporte", despedida="Já te passo."))
    assert DETALHE_ACAO_JA_TENTADA in segunda["detalhe"] and DETALHE_ACAO_JA_TENTADA in terceira["detalhe"]
    assert len(gateway.pedidos) == 1


def test_pedido_que_chegou_ao_painel_e_ficou_sem_resposta_presume_que_a_despedida_saiu() -> None:
    gateway = GatewayQueFalha(ErroGateway("O gateway de ações não respondeu; a ação não foi confirmada.", pode_ter_executado=True))
    f = _ferramentas(gateway)
    corpo = json.loads(_por_nome(f, "concluir_atendimento").executar(despedida="Até logo!"))
    assert corpo["aviso"] == AVISO_FALHA_APOS_DESPEDIDA and corpo["detalhe"] == DETALHE_FALHA_APOS_DESPEDIDA
    assert f.acoes[0].despedida_enviada is True


def test_sem_certeza_de_que_o_painel_recebeu_nao_ha_silencio() -> None:
    # `pode_ter_executado` falso (padrão): o contato nunca fica sem resposta por presunção.
    f = _ferramentas(GatewayQueFalha(ErroGateway("não alcançou")))
    corpo = json.loads(_por_nome(f, "concluir_atendimento").executar(despedida="Até logo!"))
    assert corpo["aviso"] == AVISO_ACAO_NAO_CONFIRMADA and f.acoes[0].despedida_enviada is False


def _pedido_http() -> PedidoAcao:
    return PedidoAcao(tenant_id="t", agente_id="a", snapshot_id="s", modo="producao", conversa_id="c", acao="concluir_atendimento", parametros={"despedida": "Até logo!"}, request_id="r")


def _gateway_http(tratador: Any) -> Any:
    import httpx

    from motor.infrastructure.gateway_http import GatewayAcoesHttp

    return GatewayAcoesHttp("http://gateway.teste/internal/acoes", "tok", httpx.Client(transport=httpx.MockTransport(tratador)))


def _levantar(erro: Exception) -> Callable[[Any], Any]:
    def tratador(_req: Any) -> Any:
        raise erro

    return tratador


def _resposta(status: int, conteudo: bytes = b"{}") -> Callable[[Any], Any]:
    import httpx

    return lambda _req: httpx.Response(status, content=conteudo)


def test_gateway_http_so_presume_execucao_quando_o_pedido_foi_enviado_e_ficou_sem_resposta() -> None:
    import httpx

    def pode(tratador: Any) -> bool:
        try:
            _gateway_http(tratador).pedir(_pedido_http(), 5.0)
        except ErroGateway as erro:
            return erro.pode_ter_executado
        raise AssertionError("deveria falhar")

    # Depois do envio, sem resposta: pode ter executado.
    assert pode(_levantar(httpx.ReadTimeout("lento"))) is True
    assert pode(_levantar(httpx.ReadError("caiu"))) is True
    assert pode(_levantar(httpx.RemoteProtocolError("fechou sem responder"))) is True
    # Antes do envio, ou resposta do painel/proxy que não é execução: nada foi feito.
    assert pode(_levantar(httpx.ConnectError("recusada"))) is False
    assert pode(_levantar(httpx.ConnectTimeout("sem rota"))) is False
    assert pode(_levantar(httpx.PoolTimeout("fila"))) is False
    assert pode(_resposta(502)) is False
    assert pode(_resposta(503)) is False
    assert pode(_resposta(401)) is False
    assert pode(_resposta(429)) is False
    assert pode(_resposta(200, b"nao e json")) is False
    assert pode(_resposta(200, b'{"sucesso": "sim", "simulada": false}')) is False


def test_falhas_do_gateway_http_antes_da_execucao_com_despedida_escrita_nao_geram_silencio() -> None:
    import httpx

    casos = [
        _levantar(httpx.ConnectError("recusada")),
        _resposta(502),
        _resposta(401),
        _resposta(429),
        _resposta(200, b"nao e json"),
    ]
    for tratador in casos:
        f = _ferramentas(_gateway_http(tratador))
        corpo = json.loads(_por_nome(f, "concluir_atendimento").executar(despedida="Até logo!"))
        assert corpo["aviso"] == AVISO_ACAO_NAO_CONFIRMADA
        assert f.acoes[0].despedida_enviada is False and f.acoes[0].sucesso is False


def test_gateway_http_cortado_depois_do_envio_com_despedida_escrita_presume_que_ela_saiu() -> None:
    import httpx

    f = _ferramentas(_gateway_http(_levantar(httpx.ReadTimeout("lento"))))
    corpo = json.loads(_por_nome(f, "concluir_atendimento").executar(despedida="Até logo!"))
    assert corpo["aviso"] == AVISO_FALHA_APOS_DESPEDIDA and f.acoes[0].despedida_enviada is True


def test_gateway_sem_resposta_sem_despedida_ou_no_teste_nao_suprime_a_resposta() -> None:
    f = _ferramentas(GatewayQueFalha(ErroGateway("O gateway de ações não respondeu; a ação não foi confirmada.")))
    corpo = json.loads(_por_nome(f, "concluir_atendimento").executar(despedida="   "))
    assert corpo["aviso"] == AVISO_ACAO_NAO_CONFIRMADA and f.acoes[0].despedida_enviada is False
    teste = _ferramentas(GatewayQueFalha(ErroGateway("sem resposta")))
    teste._entrada.modo = "teste"  # type: ignore[attr-defined]
    corpo = json.loads(_por_nome(teste, "concluir_atendimento").executar(despedida="Até logo!"))
    assert corpo["aviso"] == AVISO_ACAO_NAO_CONFIRMADA and teste.acoes[0].despedida_enviada is False


def test_recusa_do_gateway_antes_de_agir_nao_e_falha_apos_despedida() -> None:
    # O gateway recusou (parâmetro, trava...) sem enviar a despedida: sem `despedida_enviada`, o agente segue a conversa como sempre.
    recusa = ResultadoAcao(sucesso=False, simulada=False, detalhe="Equipe de destino indisponível.", dados=None)
    f = _ferramentas(GatewayQueFalha(recusa))
    corpo = json.loads(_por_nome(f, "transferir_atendimento").executar(destino="comercial", despedida="Já te passo."))
    assert corpo["detalhe"] == "Equipe de destino indisponível." and f.acoes[0].despedida_enviada is False


def test_fluxo_completo_falha_apos_despedida_suprime_a_resposta_do_modelo(
    criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, gateway: GatewayFalso
) -> None:
    gateway.comportamento = "falha_apos_despedida"
    textos_do_modelo: list[str] = []

    def roteiro(mensagens: Any, resultados: list[ToolMessage]) -> Any:
        if not resultados:
            return ("transferir_atendimento", {"destino": "comercial", "despedida": "Já te passo para o time."})
        textos_do_modelo.append(str(resultados[-1].content))
        return "Desculpe, tive um erro técnico e não consegui transferir. Aguarde um instante."

    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(roteiro)})
    saida = motor.ok(corpo(_snapshot(cenario, "producao"), "quero falar com vendas", modo="producao", conversa_id=f"c-{uuid.uuid4().hex}"))
    assert saida["status"] == "ok" and saida["resposta"] == "" and "mensagens" not in saida
    assert saida["acoes"][0]["sucesso"] is False and saida["acoes"][0]["despedida_enviada"] is True
    assert saida["formatacao"]["status"] in ("desligada", "ignorada")
    assert AVISO_FALHA_APOS_DESPEDIDA in textos_do_modelo[0] and "Uppchannel" not in textos_do_modelo[0]


def test_sucesso_e_recusa_nao_trazem_a_chave_despedida_enviada(criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, gateway: GatewayFalso) -> None:
    def roteiro(mensagens: Any, resultados: list[ToolMessage]) -> Any:
        return ("concluir_atendimento", {"despedida": "Tchau!"}) if not resultados else ""

    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(roteiro)})
    saida = motor.ok(corpo(_snapshot(cenario, "teste"), "era só isso"))
    assert "despedida_enviada" not in saida["acoes"][0]
    gateway.comportamento = "recusa"
    motor2 = criar_motor(fabricas={"demonstracao": FabricaFalsa(lambda m, r: ("concluir_atendimento", {"despedida": "x"}) if not r else "Segue a conversa.")})
    saida2 = motor2.ok(corpo(_snapshot(cenario, "producao"), "oi", modo="producao", conversa_id=f"c-{uuid.uuid4().hex}"))
    assert saida2["resposta"].endswith("Segue a conversa.") and "despedida_enviada" not in saida2["acoes"][0]
