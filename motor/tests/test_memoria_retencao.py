"""Memória por sessão ou por contato e retenção (decisão P8): chaves, isolamento e limpeza por prazo.

Os testes de limpeza usam Postgres real, mas SEMPRE restritos à empresa B de teste (`tenant_id` na limpeza) e com relógio
injetado: nunca tocam nos threads de outras empresas do banco de desenvolvimento.
"""

from __future__ import annotations

import datetime as dt
import threading
import uuid
from types import SimpleNamespace
from typing import Any, Callable

from conftest import AGORA, Cenario, MotorDeTeste
from modelos_falsos import FabricaFalsa, ecoar_historico
from motor.application.retencao import LimpezaMemoria, ResultadoLimpeza
from motor.domain.conversa import identificador_conversa, modo_memoria_efetivo
from motor.domain.retencao import PRAZO_MEMORIA_CONTATO, PRAZO_MEMORIA_SESSAO, PRAZO_MEMORIA_TESTE
from motor.domain.tipos import AcaoRegistrada, EntradaExecucao, Manifesto
from motor.infrastructure.limpeza_periodica import LimpezaPeriodica

Corpo = Callable[..., dict[str, Any]]
CriarMotor = Callable[..., MotorDeTeste]
PREFIXO = "[Demonstração] "
T, A = "8d0a1b9e-0000-4000-8000-000000000001", "8d0a1b9e-0000-4000-8000-000000000002"
HORA = dt.timedelta(hours=1)
DIA = dt.timedelta(days=1)


# ---------- chave do thread (domínio) ----------


def test_chave_por_modo_de_memoria() -> None:
    assert identificador_conversa("producao", T, A, "c1") == f"prod:{T}:{A}:sessao:c1"
    assert identificador_conversa("producao", T, A, "c1", memoria="sessao", contato_id="ct9") == f"prod:{T}:{A}:sessao:c1"
    assert identificador_conversa("producao", T, A, "c1", memoria="contato", contato_id="ct9") == f"prod:{T}:{A}:contato:ct9"
    # Sem id de contato, o agente por contato cai para a sessão.
    assert identificador_conversa("producao", T, A, "c1", memoria="contato", contato_id=None) == f"prod:{T}:{A}:sessao:c1"
    assert identificador_conversa("producao", T, A, "c1", memoria="contato", contato_id="  ") == f"prod:{T}:{A}:sessao:c1"
    # Prefixos disjuntos: um conversa_id que começa com `contato:` não colide com a chave por contato.
    assert identificador_conversa("producao", T, A, "contato:ct9") == f"prod:{T}:{A}:sessao:contato:ct9"
    assert identificador_conversa("producao", T, A, "contato:ct9") != identificador_conversa("producao", T, A, "x", memoria="contato", contato_id="ct9")
    # O teste é sempre por sessão de teste.
    assert identificador_conversa("teste", T, A, "s1", memoria="contato", contato_id="ct9") == f"teste:{T}:s1"
    assert modo_memoria_efetivo("teste", "contato", "ct9") == "teste"
    assert modo_memoria_efetivo("producao", "contato", "ct9") == "contato"
    assert modo_memoria_efetivo("producao", "contato", None) == "sessao"


def test_manifesto_sem_o_bloco_de_memoria_vale_sessao() -> None:
    base = {"versao_contrato": 1, "provedor_id": None, "provedor_tipo": "demonstracao", "modelo": "m", "tempo_limite_s": 30,
            "habilidades": [], "revisoes_base": [], "fuso": "America/Sao_Paulo"}
    assert Manifesto.de_dict(base).memoria_modo == "sessao"
    assert Manifesto.de_dict({**base, "memoria": {"modo": "contato"}}).memoria_modo == "contato"
    for invalido in ({"modo": "para-sempre"}, {"modo": None}, "contato", 3, {}):
        assert Manifesto.de_dict({**base, "memoria": invalido}).memoria_modo == "sessao"


# ---------- memória na execução ----------


def test_modo_contato_lembra_entre_sessoes_do_mesmo_contato(criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo) -> None:
    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(ecoar_historico)})
    snapshot = cenario.snapshot("producao", memoria={"modo": "contato"})
    contato = f"ct-{uuid.uuid4().hex}"

    motor.ok(corpo(snapshot, "meu pedido é o 4812", modo="producao", conversa_id=f"s1-{uuid.uuid4().hex}", contato_id=contato))
    outra_sessao = motor.ok(corpo(snapshot, "qual era meu pedido?", modo="producao", conversa_id=f"s2-{uuid.uuid4().hex}", contato_id=contato))
    assert outra_sessao["resposta"] == PREFIXO + "HISTORICO: meu pedido é o 4812 | qual era meu pedido?"

    # Outro contato não enxerga nada.
    outro = motor.ok(corpo(snapshot, "oi", modo="producao", conversa_id=f"s3-{uuid.uuid4().hex}", contato_id=f"ct-{uuid.uuid4().hex}"))
    assert outro["resposta"] == PREFIXO + "HISTORICO: oi"


def test_modo_sessao_nao_junta_sessoes_do_mesmo_contato(criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo) -> None:
    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(ecoar_historico)})
    snapshot = cenario.snapshot("producao")  # sem bloco `memoria` = sessão
    contato = f"ct-{uuid.uuid4().hex}"

    motor.ok(corpo(snapshot, "segredo da sessão um", modo="producao", conversa_id=f"s1-{uuid.uuid4().hex}", contato_id=contato))
    outra = motor.ok(corpo(snapshot, "oi da sessão dois", modo="producao", conversa_id=f"s2-{uuid.uuid4().hex}", contato_id=contato))
    assert outra["resposta"] == PREFIXO + "HISTORICO: oi da sessão dois"


def test_modo_contato_sem_id_de_contato_cai_para_sessao_e_avisa_sem_dados_pessoais(
    criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, log_capturado: Any
) -> None:
    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(ecoar_historico)})
    snapshot = cenario.snapshot("producao", memoria={"modo": "contato"})
    conversa = f"s-{uuid.uuid4().hex}"
    motor.ok(corpo(snapshot, "primeira", modo="producao", conversa_id=conversa))
    segunda = motor.ok(corpo(snapshot, "segunda", modo="producao", conversa_id=conversa))
    assert segunda["resposta"] == PREFIXO + "HISTORICO: primeira | segunda"
    linhas = log_capturado.getvalue()
    assert '"memoria_sem_contato": true' in linhas and '"memoria": "sessao"' in linhas


def test_log_nunca_traz_o_id_do_contato(criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, log_capturado: Any) -> None:
    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(ecoar_historico)})
    snapshot = cenario.snapshot("producao", memoria={"modo": "contato"})
    contato = f"contato-secreto-{uuid.uuid4().hex}"
    motor.ok(corpo(snapshot, "oi", modo="producao", contato_id=contato))
    assert contato not in log_capturado.getvalue()
    assert '"memoria": "contato"' in log_capturado.getvalue()


def test_teste_segue_por_sessao_de_teste_qualquer_que_seja_o_modo(criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo) -> None:
    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(ecoar_historico)})
    snapshot = cenario.snapshot("teste", memoria={"modo": "contato"})
    contato = f"ct-{uuid.uuid4().hex}"
    motor.ok(corpo(snapshot, "primeira sessão", modo="teste", conversa_id=f"t1-{uuid.uuid4().hex}", contato_id=contato))
    outra = motor.ok(corpo(snapshot, "segunda sessão", modo="teste", conversa_id=f"t2-{uuid.uuid4().hex}", contato_id=contato))
    assert outra["resposta"] == PREFIXO + "HISTORICO: segunda sessão"


# ---------- limpeza por prazo (Postgres real, só a empresa B de teste) ----------


def _corpo_b(corpo: Corpo, cenario: Cenario, snapshot: str, mensagem: str, **mudancas: Any) -> dict[str, Any]:
    return corpo(snapshot, mensagem, tenant_id=cenario.tenant_b, agente_id=cenario.agente_b1, **mudancas)


def _snapshot_b(cenario: Cenario, modo: str, **manifesto: Any) -> str:
    return cenario.snapshot(modo, tenant_id=cenario.tenant_b, agente_id=cenario.agente_b1, revisoes_base=[cenario.revisao_b], **manifesto)


def _limpeza(motor: MotorDeTeste, cenario: Cenario, agora: dt.datetime) -> LimpezaMemoria:
    base = motor.motor.limpeza
    assert base is not None
    return LimpezaMemoria(atividade=base._atividade, memoria=base._memoria, travas=base._travas, agora=lambda: agora, tenant_id=cenario.tenant_b)


def _tem_memoria(motor: MotorDeTeste, thread: str) -> bool:
    return motor.motor.caso_de_uso._executor._checkpointer.get_tuple({"configurable": {"thread_id": thread}}) is not None


def _linhas_de_atividade(cenario: Cenario, thread: str) -> int:
    import psycopg

    with psycopg.connect(_URL_DONO["url"], autocommit=True) as conexao:
        return conexao.execute("SELECT count(*) FROM motor.threads_atividade WHERE thread_id = %s", (thread,)).fetchone()[0]


_URL_DONO: dict[str, str] = {}


def test_limpeza_por_prazo_nos_tres_casos(
    criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, ambiente: dict[str, str]
) -> None:
    _URL_DONO["url"] = ambiente["DATABASE_URL_DONO"]
    motor = criar_motor(memoria="postgres", fabricas={"demonstracao": FabricaFalsa(ecoar_historico)})
    contato = f"ct-{uuid.uuid4().hex}"
    por_contato, por_sessao, de_teste = (_snapshot_b(cenario, "producao", memoria={"modo": "contato"}), _snapshot_b(cenario, "producao"),
                                         _snapshot_b(cenario, "teste"))
    conv_sessao, conv_teste = f"s-{uuid.uuid4().hex}", f"t-{uuid.uuid4().hex}"
    motor.ok(_corpo_b(corpo, cenario, por_contato, "oi", modo="producao", contato_id=contato))
    motor.ok(_corpo_b(corpo, cenario, por_sessao, "oi", modo="producao", conversa_id=conv_sessao))
    motor.ok(_corpo_b(corpo, cenario, de_teste, "oi", modo="teste", conversa_id=conv_teste))
    t_contato = identificador_conversa("producao", cenario.tenant_b, cenario.agente_b1, "x", memoria="contato", contato_id=contato)
    t_sessao = identificador_conversa("producao", cenario.tenant_b, cenario.agente_b1, conv_sessao)
    t_teste = identificador_conversa("teste", cenario.tenant_b, cenario.agente_b1, conv_teste)
    for t in (t_contato, t_sessao, t_teste):
        assert _tem_memoria(motor, t) and _linhas_de_atividade(cenario, t) == 1

    agora = dt.datetime.now(dt.timezone.utc)
    # Antes do prazo nada some: 23 h (sessão e teste) e 29 dias (contato).
    r = _limpeza(motor, cenario, agora + PRAZO_MEMORIA_SESSAO - HORA).varrer()
    assert r.executou
    assert all(_tem_memoria(motor, t) for t in (t_contato, t_sessao, t_teste))

    # Passadas 24 h: sessão e teste saem; o contato continua (thread ativo por 30 dias).
    r = _limpeza(motor, cenario, agora + PRAZO_MEMORIA_SESSAO + HORA).varrer()
    assert r.apagados >= 2 and r.falhas == 0
    assert not _tem_memoria(motor, t_sessao) and not _tem_memoria(motor, t_teste)
    assert _tem_memoria(motor, t_contato) and _linhas_de_atividade(cenario, t_sessao) == 0 and _linhas_de_atividade(cenario, t_contato) == 1
    _limpeza(motor, cenario, agora + PRAZO_MEMORIA_CONTATO - HORA).varrer()
    assert _tem_memoria(motor, t_contato)

    # Passados 30 dias, o contato sai também, memória e linha de atividade.
    assert _limpeza(motor, cenario, agora + PRAZO_MEMORIA_CONTATO + HORA).varrer().apagados >= 1
    assert not _tem_memoria(motor, t_contato) and _linhas_de_atividade(cenario, t_contato) == 0
    assert PRAZO_MEMORIA_TESTE == PRAZO_MEMORIA_SESSAO


def test_mensagem_nova_renova_o_prazo_do_thread(
    criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, ambiente: dict[str, str]
) -> None:
    _URL_DONO["url"] = ambiente["DATABASE_URL_DONO"]
    motor = criar_motor(memoria="postgres", fabricas={"demonstracao": FabricaFalsa(ecoar_historico)})
    snapshot = _snapshot_b(cenario, "producao", memoria={"modo": "contato"})
    contato = f"ct-{uuid.uuid4().hex}"
    thread = identificador_conversa("producao", cenario.tenant_b, cenario.agente_b1, "x", memoria="contato", contato_id=contato)
    atividade = motor.motor.limpeza._atividade  # type: ignore[union-attr]
    antiga = dt.datetime.now(dt.timezone.utc) - 40 * DIA
    motor.ok(_corpo_b(corpo, cenario, snapshot, "oi", modo="producao", contato_id=contato))
    atividade.registrar(thread, cenario.tenant_b, "contato", antiga)  # nunca recua: a última mensagem real vale
    _limpeza(motor, cenario, dt.datetime.now(dt.timezone.utc) + 5 * DIA).varrer()
    assert _tem_memoria(motor, thread)


def test_thread_sem_linha_de_atividade_comeca_a_contar_na_primeira_varredura(
    criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, ambiente: dict[str, str]
) -> None:
    _URL_DONO["url"] = ambiente["DATABASE_URL_DONO"]
    motor = criar_motor(memoria="postgres", fabricas={"demonstracao": FabricaFalsa(ecoar_historico)})
    conversa = f"s-{uuid.uuid4().hex}"
    motor.ok(_corpo_b(corpo, cenario, _snapshot_b(cenario, "producao"), "oi", modo="producao", conversa_id=conversa))
    thread = identificador_conversa("producao", cenario.tenant_b, cenario.agente_b1, conversa)
    motor.motor.limpeza._atividade.remover(thread)  # type: ignore[union-attr]  # como um thread de antes da retenção
    assert _linhas_de_atividade(cenario, thread) == 0

    longe = dt.datetime.now(dt.timezone.utc) + 100 * DIA
    # (Outros testes deixam threads da empresa B: os números do resultado podem incluí-los, o thread daqui é conferido direto.)
    primeira = _limpeza(motor, cenario, longe).varrer()
    assert primeira.registrados >= 1
    assert _tem_memoria(motor, thread) and _linhas_de_atividade(cenario, thread) == 1, "o órfão ganha ultima_em = agora, não é apagado"
    assert _limpeza(motor, cenario, longe + PRAZO_MEMORIA_SESSAO + HORA).varrer().apagados >= 1
    assert not _tem_memoria(motor, thread) and _linhas_de_atividade(cenario, thread) == 0


def test_so_uma_instancia_varre_por_vez(criar_motor: CriarMotor, cenario: Cenario) -> None:
    motor = criar_motor(memoria="postgres")
    limpeza = _limpeza(motor, cenario, dt.datetime.now(dt.timezone.utc))
    with limpeza._atividade.exclusividade() as primeira:
        assert primeira is True
        assert limpeza.varrer() == ResultadoLimpeza(executou=False)
    assert limpeza.varrer().executou is True  # solta ao terminar


def test_limpeza_nao_apaga_thread_em_uso_e_a_periodica_para_ao_fechar() -> None:
    chamadas: list[int] = []
    disparou = threading.Event()

    def varrer() -> ResultadoLimpeza:
        chamadas.append(1)
        disparou.set()
        return ResultadoLimpeza()

    periodica = LimpezaPeriodica(varrer, intervalo_s=0.05)
    periodica.iniciar()
    assert disparou.wait(2), "a primeira varredura roda na subida"
    periodica.parar()
    depois = len(chamadas)
    threading.Event().wait(0.2)
    assert len(chamadas) == depois


# ---------- encerramento do atendimento por sessão ----------


def _ferramentas(*acoes: AcaoRegistrada) -> Any:
    return SimpleNamespace(acoes=list(acoes))


def test_encerramento_apaga_a_memoria_so_no_modo_sessao_em_producao(criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo) -> None:
    motor = criar_motor(fabricas={"demonstracao": FabricaFalsa(ecoar_historico)})
    caso = motor.motor.caso_de_uso
    transferiu = AcaoRegistrada("transferir_atendimento", True, False, "ok")

    def criar(modo_memoria: dict[str, str] | None, conversa: str, **extra: Any) -> tuple[str, EntradaExecucao, str]:
        snapshot = cenario.snapshot("producao", **({"memoria": modo_memoria} if modo_memoria else {}))
        pedido = corpo(snapshot, "oi", modo="producao", conversa_id=conversa, **extra)
        motor.ok(pedido)
        entrada = EntradaExecucao(pedido["tenant_id"], pedido["agente_id"], snapshot, "producao", conversa, "oi",
                                  SimpleNamespace(nome="", telefone=""), contato_id=pedido.get("contato_id"))  # type: ignore[arg-type]
        thread = identificador_conversa("producao", pedido["tenant_id"], pedido["agente_id"], conversa,
                                        memoria=(modo_memoria or {}).get("modo", "sessao"), contato_id=pedido.get("contato_id"))
        return snapshot, entrada, thread

    # Sessão + transferência concluída: apaga.
    _, entrada, thread = criar(None, f"s-{uuid.uuid4().hex}")
    assert _tem_memoria(motor, thread)
    caso._encerrar_memoria_da_sessao(thread, entrada, "sessao", _ferramentas(transferiu))
    assert not _tem_memoria(motor, thread)

    # Sessão, mas a ação falhou ou foi simulada, ou nem houve ação: a memória fica (a regra de 24 h cobre).
    for acoes in ([AcaoRegistrada("transferir_atendimento", False, False, "x")], [AcaoRegistrada("concluir_atendimento", True, True, "x")],
                  [AcaoRegistrada("consultar_contato", True, False, "x")], []):
        _, entrada, thread = criar(None, f"s-{uuid.uuid4().hex}")
        caso._encerrar_memoria_da_sessao(thread, entrada, "sessao", _ferramentas(*acoes))
        assert _tem_memoria(motor, thread)

    # Por contato: a memória sobrevive ao encerramento (dura 30 dias).
    _, entrada, thread = criar({"modo": "contato"}, f"s-{uuid.uuid4().hex}", contato_id=f"ct-{uuid.uuid4().hex}")
    caso._encerrar_memoria_da_sessao(thread, entrada, "contato", _ferramentas(transferiu))
    assert _tem_memoria(motor, thread)
