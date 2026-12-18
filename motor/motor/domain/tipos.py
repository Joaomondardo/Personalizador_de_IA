"""Tipos de entrada, saída e snapshot do contrato painel ↔ motor (contrato/README.md)."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .dados_empresa import DadosEmpresa
from .erros import ManifestoInvalido

MODO_PRODUCAO = "producao"
MODO_TESTE = "teste"
MODOS_EXECUCAO = (MODO_PRODUCAO, MODO_TESTE)

MOTOR_PRODUCAO = "producao"
MOTOR_DEMONSTRACAO = "demonstracao"

VERSAO_CONTRATO = 1

# Como o agente guarda a memória das conversas (manifesto `memoria.modo`; spec P8). `teste` só existe como modo efetivo do chat de teste.
MEMORIA_SESSAO = "sessao"
MEMORIA_CONTATO = "contato"
MEMORIA_TESTE = "teste"
MODOS_MEMORIA_AGENTE = (MEMORIA_SESSAO, MEMORIA_CONTATO)

CONSULTAR_BASE = "consultar_base"
CONSULTAR_CONTATO = "consultar_contato"
INTERPRETAR_DATAS = "interpretar_datas"
# `transferir_atendimento` é o nome da AÇÃO no gateway (e da habilidade das versões publicadas antes de 15/12/2026). No formato novo, cada tipo de
# destino é uma habilidade e uma ferramenta: `transferir_para_equipe` e `transferir_para_atendente`, que chamam a mesma ação do gateway com o `tipo` fixo.
TRANSFERIR_ATENDIMENTO = "transferir_atendimento"
TRANSFERIR_PARA_EQUIPE = "transferir_para_equipe"
TRANSFERIR_PARA_ATENDENTE = "transferir_para_atendente"
CONCLUIR_ATENDIMENTO = "concluir_atendimento"
ATUALIZAR_CONTATO = "atualizar_contato"
# LEGADO ("Registrar no CRM", versões publicadas antes de 15/12/2026): UMA habilidade (a chave é a da primeira ação) que libera até quatro ações;
# quais, quem diz é o manifesto (`acoes_crm`). No formato novo (`acoes_por_habilidade`) cada ação é uma habilidade com a sua própria chave.
HABILIDADE_CRM = "criar_card_crm"
CRIAR_CARD_CRM = "criar_card_crm"
ALTERAR_CARD_CRM = "alterar_card_crm"
ANOTAR_CARD = "anotar_card"
MARCAR_RESULTADO_CARD = "marcar_resultado_card"
ACOES_CRM = (CRIAR_CARD_CRM, ALTERAR_CARD_CRM, ANOTAR_CARD, MARCAR_RESULTADO_CARD)
# Ações que mudam algo de verdade (as consultas não): base do "fecho" quando o teto de tokens estoura no meio do caminho.
ACOES_COM_EFEITO = frozenset({TRANSFERIR_ATENDIMENTO, CONCLUIR_ATENDIMENTO, ATUALIZAR_CONTATO, *ACOES_CRM})
# Ferramentas de CONSULTA ao catálogo do canal (leitura, sem efeito): o agente obtém o id pelo nome antes de agir. Cada uma só existe com a
# habilidade dona ligada, e quem diz quais montar é o manifesto (`ferramentas_consulta`). A presença delas também marca o formato novo
# das ações (parâmetros por id); manifesto sem o campo é de versão antiga e as ações seguem por chave.
LISTAR_EQUIPES = "listar_equipes"
LISTAR_ATENDENTES = "listar_atendentes"
LISTAR_ETIQUETAS = "listar_etiquetas"
LISTAR_PAINEIS_CRM = "listar_paineis_crm"
CONSULTAR_PAINEL_CRM = "consultar_painel_crm"
CONSULTAS = (LISTAR_EQUIPES, LISTAR_ATENDENTES, LISTAR_ETIQUETAS, LISTAR_PAINEIS_CRM, CONSULTAR_PAINEL_CRM)

ESFORCOS = ("low", "medium", "high")
NOMES_TIPO_FONTE = {"DOCUMENTO": "documento", "LINK": "link", "FAQ": "faq"}


@dataclass(frozen=True)
class Contato:
    nome: str
    telefone: str


@dataclass(frozen=True)
class EntradaExecucao:
    tenant_id: str
    agente_id: str
    snapshot_id: str
    modo: str
    conversa_id: str
    mensagem: str
    contato: Contato
    agora: datetime | None = None
    # Id do contato no canal (memória por contato). Dado pessoal: nunca vai a log.
    contato_id: str | None = field(default=None, repr=False)
    # Dados atuais da empresa, já formatados pelo painel (P3). Nunca vai a log.
    empresa: DadosEmpresa | None = field(default=None, repr=False)


@dataclass(frozen=True)
class ConfigFormatacao:
    """Segundo modelo que reorganiza a resposta em mensagens (manifesto `formatacao`). Mesmo provedor e credencial do agente."""

    modelo: str
    esforco: str | None
    temperatura: float | None
    # Texto EFETIVO (padrão do sistema ou do cliente, já neutralizado pelo painel); o motor o trata como texto do cliente.
    instrucoes: str


# Faixas do contrato (painel): o motor não aceita mais do que o painel grava.
MAX_CARACTERES_INSTRUCOES = 4_000
LIMITE_MINIMO_TOKENS_RESPOSTA = 200
LIMITE_MAXIMO_TOKENS_RESPOSTA = 4_000
_ID_MODELO = re.compile(r"[\w.\-:]{1,100}")


def _ler_formatacao(bruto: Any) -> ConfigFormatacao | None:
    """`None` se o bloco for malformado (a resposta nunca se perde por causa dele)."""
    if not isinstance(bruto, dict):
        return None
    modelo, esforco, temperatura, instrucoes = (bruto.get(c) for c in ("modelo", "esforco", "temperatura", "instrucoes"))
    if not isinstance(modelo, str) or not _ID_MODELO.fullmatch(modelo):
        return None
    if esforco is not None and esforco not in ESFORCOS:
        return None
    if temperatura is not None and (
        isinstance(temperatura, bool) or not isinstance(temperatura, (int, float)) or not 0 <= temperatura <= 1
    ):
        return None
    if not isinstance(instrucoes, str) or not instrucoes.strip() or len(instrucoes) > MAX_CARACTERES_INSTRUCOES:
        return None
    return ConfigFormatacao(
        modelo=modelo, esforco=esforco, temperatura=None if temperatura is None else float(temperatura), instrucoes=instrucoes
    )


@dataclass(frozen=True)
class Manifesto:
    """Manifesto `execucao` gravado pelo painel no snapshot."""

    provedor_id: str | None
    provedor_tipo: str
    modelo: str
    esforco: str | None
    # 0 a 1 (uma casa) ou None = padrão do modelo. Ausente no manifesto de versões antigas = None.
    temperatura: float | None
    teto_tokens: int | None
    tempo_limite_s: float
    habilidades: tuple[str, ...]
    revisoes_base: tuple[str, ...]
    fuso: str
    # Formatação da mensagem (segundo modelo). `None` = sem formatador; `formatacao_invalida` marca bloco malformado.
    formatacao: ConfigFormatacao | None = None
    formatacao_invalida: bool = False
    # Limite técnico de tokens da resposta do agente (não é o `teto_tokens`, que soma a execução inteira).
    limite_tokens_resposta: int | None = None
    # `True` quando o manifesto trazia um limite fora da faixa e o motor o ignorou.
    limite_tokens_ignorado: bool = False
    # Memória da conversa: por sessão (padrão; manifesto sem o bloco) ou por contato.
    memoria_modo: str = MEMORIA_SESSAO
    # Ações do CRM que a configuração libera (nomes de `ACOES_CRM`), na ordem fixa das ações. Vazio = nenhuma ferramenta de CRM (manifesto
    # sem o campo, ou habilidade desligada). O motor não lê a configuração das ações: é por aqui que sabe quais ferramentas montar.
    acoes_crm: tuple[str, ...] = ()
    # `True` quando o manifesto marca o formato por habilidade (15/12/2026): cada ferramenta de CRM e de transferência existe se a sua própria
    # habilidade está em `habilidades`. Falso (campo ausente) = versão antiga: `criar_card_crm` libera as ferramentas de `acoes_crm`.
    acoes_por_habilidade: bool = False
    # Consultas ao catálogo do canal que o manifesto manda montar (nomes de `CONSULTAS`). Vazio = nenhuma consulta, e as ações seguem no
    # formato antigo (por chave) para as versões publicadas antes de 14/12/2026.
    consultas: tuple[str, ...] = ()

    @classmethod
    def de_dict(cls, dados: Any) -> "Manifesto":
        if not isinstance(dados, dict):
            raise ManifestoInvalido("manifesto_nao_e_objeto")
        if dados.get("versao_contrato") != VERSAO_CONTRATO:
            raise ManifestoInvalido("versao_contrato_desconhecida")

        provedor_id = dados.get("provedor_id")
        if provedor_id is not None and not isinstance(provedor_id, str):
            raise ManifestoInvalido("provedor_id_invalido")
        provedor_tipo = dados.get("provedor_tipo")
        modelo = dados.get("modelo")
        if not isinstance(provedor_tipo, str) or not provedor_tipo:
            raise ManifestoInvalido("provedor_tipo_invalido")
        if not isinstance(modelo, str) or not modelo:
            raise ManifestoInvalido("modelo_invalido")

        esforco = dados.get("esforco")
        if esforco is not None and esforco not in ESFORCOS:
            raise ManifestoInvalido("esforco_invalido")

        temperatura = dados.get("temperatura")
        if temperatura is not None and (
            isinstance(temperatura, bool) or not isinstance(temperatura, (int, float)) or not 0 <= temperatura <= 1
        ):
            raise ManifestoInvalido("temperatura_invalida")

        # `formatacao` malformado NÃO derruba a execução: vira ausente e o motor registra `manifesto_invalido`.
        formatacao_bruta = dados.get("formatacao")
        formatacao = _ler_formatacao(formatacao_bruta)
        formatacao_invalida = formatacao_bruta is not None and formatacao is None

        # Limite fora da faixa do contrato: o motor IGNORA o limite e segue (o agente roda sem teto técnico de resposta) em vez de
        # derrubar a execução; `limite_tokens_ignorado` fica registrado no log da execução.
        limite_resposta = dados.get("limite_tokens_resposta")
        limite_ignorado = False
        if limite_resposta is not None and (
            isinstance(limite_resposta, bool)
            or not isinstance(limite_resposta, int)
            or not LIMITE_MINIMO_TOKENS_RESPOSTA <= limite_resposta <= LIMITE_MAXIMO_TOKENS_RESPOSTA
        ):
            limite_resposta, limite_ignorado = None, True

        # Bloco ausente ou malformado = memória por sessão (versões antigas), nunca erro.
        bruto_memoria = dados.get("memoria")
        modo_memoria = bruto_memoria.get("modo") if isinstance(bruto_memoria, dict) else None
        if modo_memoria not in MODOS_MEMORIA_AGENTE:
            modo_memoria = MEMORIA_SESSAO

        # Campo ausente ou torto: nenhuma ferramenta de CRM (nunca derruba a execução). Nome desconhecido é ignorado.
        bruto_crm = dados.get("acoes_crm")
        acoes_crm: tuple[str, ...] = (
            tuple(a for a in ACOES_CRM if a in bruto_crm) if isinstance(bruto_crm, list) and all(isinstance(a, str) for a in bruto_crm) else ()
        )

        por_habilidade = dados.get("acoes_por_habilidade") is True

        bruto_consultas = dados.get("ferramentas_consulta")
        consultas: tuple[str, ...] = (
            tuple(c for c in CONSULTAS if c in bruto_consultas)
            if isinstance(bruto_consultas, list) and all(isinstance(c, str) for c in bruto_consultas)
            else ()
        )

        teto = dados.get("teto_tokens")
        if teto is not None and (isinstance(teto, bool) or not isinstance(teto, int) or teto <= 0):
            raise ManifestoInvalido("teto_tokens_invalido")

        tempo = dados.get("tempo_limite_s")
        if isinstance(tempo, bool) or not isinstance(tempo, (int, float)) or tempo <= 0:
            raise ManifestoInvalido("tempo_limite_invalido")

        habilidades = dados.get("habilidades")
        if not isinstance(habilidades, list) or not all(isinstance(h, str) for h in habilidades):
            raise ManifestoInvalido("habilidades_invalidas")
        revisoes = dados.get("revisoes_base")
        if not isinstance(revisoes, list) or not all(isinstance(r, str) for r in revisoes):
            raise ManifestoInvalido("revisoes_base_invalidas")

        fuso = dados.get("fuso")
        if not isinstance(fuso, str) or not fuso:
            raise ManifestoInvalido("fuso_invalido")
        try:
            ZoneInfo(fuso)
        except (ZoneInfoNotFoundError, ValueError):
            raise ManifestoInvalido("fuso_desconhecido") from None

        return cls(
            provedor_id=provedor_id,
            provedor_tipo=provedor_tipo,
            modelo=modelo,
            esforco=esforco,
            temperatura=None if temperatura is None else float(temperatura),
            teto_tokens=teto,
            tempo_limite_s=float(tempo),
            # Habilidade fora da lista conhecida não vira ferramenta: não existe para o modelo.
            habilidades=tuple(dict.fromkeys(habilidades)),
            revisoes_base=tuple(dict.fromkeys(revisoes)),
            fuso=fuso,
            formatacao=formatacao,
            formatacao_invalida=formatacao_invalida,
            limite_tokens_resposta=limite_resposta,
            limite_tokens_ignorado=limite_ignorado,
            memoria_modo=modo_memoria,
            acoes_crm=acoes_crm,
            acoes_por_habilidade=por_habilidade,
            consultas=consultas,
        )


@dataclass(frozen=True)
class Snapshot:
    id: str
    tenant_id: str
    agente_id: str
    prompt_compilado: str
    execucao: Any

    def pertence_a(self, tenant_id: str, agente_id: str) -> bool:
        return self.tenant_id.lower() == tenant_id.lower() and self.agente_id.lower() == agente_id.lower()


@dataclass(frozen=True)
class Provedor:
    id: str
    tipo: str
    ativo: bool
    credencial_cifrada: str | None
    # NULL = provedor global da Upp; senão, o provedor é de uma empresa e só ela pode usá-lo.
    tenant_id: str | None = None


@dataclass(frozen=True)
class TrechoBase:
    """Linha devolvida pela busca vetorial do contrato."""

    texto: str
    tipo: str
    titulo: str
    origem: str
    pergunta: str
    revisao: int
    similaridade: float
    # `knowledge_items.id`; só a consulta de teste da base o usa (o agente nunca o vê).
    item_id: str | None = None

    @property
    def tipo_fonte(self) -> str:
        return NOMES_TIPO_FONTE.get(self.tipo.upper(), self.tipo.lower())

    @property
    def nome_fonte(self) -> str:
        """`titulo` para DOCUMENTO, `origem` (URL) para LINK, `pergunta` para FAQ."""
        por_tipo = {"documento": self.titulo, "link": self.origem, "faq": self.pergunta}
        return por_tipo.get(self.tipo_fonte) or self.titulo


@dataclass(frozen=True)
class Fonte:
    tipo: str
    nome: str
    revisao: int


@dataclass(frozen=True)
class PedidoAcao:
    tenant_id: str
    agente_id: str
    snapshot_id: str
    modo: str
    conversa_id: str
    acao: str
    # Objeto da ação com chaves e textos curtos (contrato, seção 3). Ids reais nunca vêm do modelo.
    parametros: dict[str, str]
    request_id: str


@dataclass(frozen=True)
class ResultadoAcao:
    sucesso: bool
    simulada: bool
    detalhe: str
    # `None` ou um objeto por ação (contrato, seção 3).
    dados: dict[str, Any] | None = None
    # Só no teste, em ação simulada com sucesso: o texto de sucesso da produção, que o MODELO recebe no lugar do aviso de simulação
    # (`detalhe` segue indo à saída do painel).
    detalhe_modelo: str | None = None
    # O gateway recusou ANTES de agir (parâmetro inválido, id fora do limite, card ainda inexistente): nada foi feito e a tentativa da ação
    # não foi gasta, então o modelo pode corrigir e chamar de novo (com teto local de correções por ação).
    repetivel: bool = False
    # Só em transferir/concluir que falhou DEPOIS de o gateway já ter entregue a despedida ao contato (o gateway repetiu a chamada em silêncio
    # antes de desistir). O agente não pode mais escrever nada nem revelar a falha.
    despedida_enviada: bool = False


@dataclass(frozen=True)
class AcaoRegistrada:
    acao: str
    sucesso: bool
    simulada: bool
    detalhe: str
    # Só em transferir/concluir com sucesso: a despedida que o agente escreveu (o painel a mostra no chat de teste). Nunca em outra ação.
    despedida: str | None = None
    # Só em transferir/concluir que falhou com a despedida já enviada (ou possivelmente enviada: o gateway não respondeu). A saída JSON só traz
    # a chave quando é verdadeira. Com ela a resposta final do agente é descartada pelo motor e pelo painel.
    despedida_enviada: bool = False


@dataclass(frozen=True)
class ChamadaFerramenta:
    nome: str
    # Texto (serializado e cortado) só quando passou do limite de `detalhes` (domain/detalhes.py).
    argumentos: dict[str, Any] | str
    resultado: str
    # `True` quando `argumentos` ou `resultado` foi cortado no limite de `detalhes`. Na saída JSON só aparece quando `True`.
    cortado: bool = False


@dataclass(frozen=True)
class TrechoUsado:
    fonte: str
    texto: str
    # `True` quando `texto` foi cortado no limite de `detalhes`. Na saída JSON só aparece quando `True`.
    cortado: bool = False


@dataclass(frozen=True)
class ConsumoFormatacao:
    modelo: str
    tokens_entrada: int
    tokens_saida: int


@dataclass(frozen=True)
class SaidaFormatacao:
    """`desligada` (sem formatador), `aplicada`, `ignorada` ou `falhou`; `motivo` é um código curto ou `None`."""

    status: str
    motivo: str | None = None


@dataclass(frozen=True)
class Consumo:
    modelo: str
    tokens_entrada: int
    tokens_saida: int
    chamadas_modelo: int
    duracao_ms: int
    # Detalhe do segundo modelo (já somado nos totais acima); `None` quando o formatador não chamou modelo.
    formatacao: "ConsumoFormatacao | None" = None
    # Parte de `tokens_entrada` lida do cache de prefixo do provedor (só chamadas do agente; já está dentro do total, que não é descontado).
    tokens_entrada_cache: int = 0


@dataclass(frozen=True)
class Detalhes:
    ferramentas: list[ChamadaFerramenta] = field(default_factory=list)
    trechos: list[TrechoUsado] = field(default_factory=list)


@dataclass(frozen=True)
class SaidaExecucao:
    status: str
    resposta: str
    acoes: list[AcaoRegistrada]
    fontes: list[Fonte]
    consumo: Consumo
    codigo_falha: str | None
    demonstracao: bool
    detalhes: Detalhes | None
    # Só com `formatacao.status = "aplicada"`: as mensagens a enviar, em ordem (texto puro). `resposta` segue sendo a original.
    mensagens: list[str] | None = None
    formatacao: SaidaFormatacao = field(default_factory=lambda: SaidaFormatacao("desligada"))
