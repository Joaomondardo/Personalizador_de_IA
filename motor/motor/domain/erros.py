"""Erros de domínio. Cada falha de execução carrega o `codigo_falha` do contrato."""

from __future__ import annotations

CODIGO_LIMITE_ITERACOES = "limite_iteracoes"
CODIGO_TEMPO_ESGOTADO = "tempo_esgotado"
CODIGO_TETO_TOKENS = "teto_tokens"
CODIGO_ERRO_PROVEDOR = "erro_provedor"
CODIGO_ERRO_INTERNO = "erro_interno"


class ErroExecucao(Exception):
    """Falha que encerra a execução com `status = "falha"`.

    `motivo` é um rótulo curto e fixo para o log; nunca contém texto de mensagem, prompt ou chave.
    """

    codigo = CODIGO_ERRO_INTERNO

    def __init__(self, motivo: str = "") -> None:
        super().__init__(motivo)
        self.motivo = motivo


class LimiteIteracoesAtingido(ErroExecucao):
    codigo = CODIGO_LIMITE_ITERACOES


class TempoEsgotado(ErroExecucao):
    codigo = CODIGO_TEMPO_ESGOTADO


class TetoTokensAtingido(ErroExecucao):
    codigo = CODIGO_TETO_TOKENS


class ErroProvedor(ErroExecucao):
    codigo = CODIGO_ERRO_PROVEDOR


class ErroInterno(ErroExecucao):
    codigo = CODIGO_ERRO_INTERNO


class SnapshotRecusado(ErroInterno):
    """Snapshot inexistente, de outro tenant ou de outro agente: nada é executado."""


class ManifestoInvalido(ErroInterno):
    """O manifesto `execucao` do snapshot não segue o contrato."""


class ErroGateway(Exception):
    """O gateway de ações não respondeu ou respondeu fora do contrato. Vira resultado de ferramenta."""

    def __init__(self, detalhe: str, pode_ter_executado: bool = False) -> None:
        super().__init__(detalhe)
        self.detalhe = detalhe
        # Verdadeiro SÓ quando o pedido provavelmente chegou ao painel e ficou sem resposta (leitura cortada depois do envio). Conexão recusada,
        # status diferente de 200 e corpo inválido ficam falsos: o painel não executou nada, e presumir a despedida deixaria o contato sem resposta.
        self.pode_ter_executado = pode_ter_executado


class EmbeddingIndisponivel(RuntimeError):
    """Modelo de embedding desconhecido ou sem chave disponível. Vira erro de ferramenta (agente) ou `embedding_indisponivel` (consulta de teste)."""


class FalhaEmbedding(RuntimeError):
    """O provedor falhou ao gerar o embedding da pergunta. Sem o texto da exceção original: ele pode trazer a pergunta."""


class ErroRespostaBase(ErroProvedor):
    """Falha na chamada do modelo que responde a consulta de teste da base. Os tokens (se a chamada terminou) entram no consumo."""

    def __init__(self, motivo: str, *, tokens_entrada: int = 0, tokens_saida: int = 0, chamou_modelo: bool = True) -> None:
        super().__init__(motivo)
        self.tokens_entrada = tokens_entrada
        self.tokens_saida = tokens_saida
        self.chamou_modelo = chamou_modelo
