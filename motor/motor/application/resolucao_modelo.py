"""Escolha do modelo da execução a partir do manifesto e do provedor cadastrado (spec 6.6 e 6.6.1)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Mapping

from ..domain.erros import ErroProvedor
from ..domain.tipos import MOTOR_DEMONSTRACAO, Manifesto
from .portas import Decifrador, FabricaModelos, RepositorioProvedor

TIPO_DEMONSTRACAO = "demonstracao"
NOME_MODELO_DEMONSTRACAO = "demonstracao"


@dataclass(frozen=True)
class ModeloResolvido:
    conversa: Any
    fabrica: FabricaModelos
    nome: str
    # A chave decifrada vive só na memória desta execução e fica fora do repr.
    chave: str | None = field(default=None, repr=False)


@dataclass(frozen=True)
class AcessoProvedor:
    fabrica: FabricaModelos
    demonstracao: bool
    # A chave decifrada vive só na memória da chamada e fica fora do repr.
    chave: str | None = field(default=None, repr=False)


class ResolvedorModelo:
    def __init__(
        self,
        *,
        modo_motor: str,
        provedores: RepositorioProvedor,
        decifrador: Decifrador,
        fabricas: Mapping[str, FabricaModelos],
    ) -> None:
        self._demonstracao = modo_motor == MOTOR_DEMONSTRACAO
        self._provedores = provedores
        self._decifrador = decifrador
        self._fabricas = fabricas

    def resolver(self, manifesto: Manifesto, tenant_id: str) -> ModeloResolvido:
        """Levanta `ErroProvedor` sem chamar modelo algum quando não há chave válida.

        `tenant_id` é o da versão (snapshot) em execução: provedor de outra empresa nunca é usado.
        """
        if self._demonstracao:
            # Modo demonstração: modelo simulado, o provedor não é consultado e nenhuma chave é exigida.
            fabrica = self._fabricas[TIPO_DEMONSTRACAO]
            conversa = fabrica.criar_conversa(
                modelo=manifesto.modelo, esforco=None, temperatura=None, chave=None, tempo_limite_s=manifesto.tempo_limite_s
            )
            return ModeloResolvido(conversa=conversa, fabrica=fabrica, nome=NOME_MODELO_DEMONSTRACAO)

        fabrica, chave = self._validar_provedor(manifesto.provedor_id, manifesto.provedor_tipo, tenant_id)

        conversa = fabrica.criar_conversa(
            modelo=manifesto.modelo,
            esforco=manifesto.esforco,
            temperatura=manifesto.temperatura,
            chave=chave,
            tempo_limite_s=manifesto.tempo_limite_s,
            limite_tokens=manifesto.limite_tokens_resposta,
        )
        return ModeloResolvido(conversa=conversa, fabrica=fabrica, nome=manifesto.modelo, chave=chave)

    def acesso(self, *, provedor_id: str | None, provedor_tipo: str, tenant_id: str) -> "AcessoProvedor":
        """Fábrica e chave para uma chamada avulsa (consulta de teste da base), com as MESMAS regras de `resolver`.

        No modo demonstração nada é consultado e nenhuma chave é exigida. Levanta `ErroProvedor` sem chamar modelo algum.
        """
        if self._demonstracao:
            return AcessoProvedor(fabrica=self._fabricas[TIPO_DEMONSTRACAO], chave=None, demonstracao=True)
        fabrica, chave = self._validar_provedor(provedor_id, provedor_tipo, tenant_id)
        return AcessoProvedor(fabrica=fabrica, chave=chave, demonstracao=False)

    def _validar_provedor(self, provedor_id: str | None, provedor_tipo: str, tenant_id: str) -> tuple[FabricaModelos, str]:
        """Confere tipo, empresa, estado e credencial do provedor e devolve a fábrica e a chave decifrada (só em memória)."""
        if provedor_tipo == TIPO_DEMONSTRACAO:
            raise ErroProvedor("provedor_demonstracao_fora_do_modo")
        fabrica = self._fabricas.get(provedor_tipo)
        if fabrica is None:
            raise ErroProvedor("provedor_sem_integracao")
        if not provedor_id:
            raise ErroProvedor("provedor_nao_informado")

        provedor = self._provedores.buscar(provedor_id)
        if provedor is None:
            raise ErroProvedor("provedor_inexistente")
        if provedor.tenant_id is not None and provedor.tenant_id.lower() != tenant_id.lower():
            # Mesmo código de "não existe": nada revela que o provedor é de outra empresa.
            raise ErroProvedor("provedor_inexistente")
        if not provedor.ativo:
            raise ErroProvedor("provedor_inativo")
        if provedor.tipo != provedor_tipo:
            raise ErroProvedor("provedor_tipo_divergente")
        if not provedor.credencial_cifrada:
            raise ErroProvedor("provedor_sem_chave")
        try:
            chave = self._decifrador.decifrar(provedor.credencial_cifrada)
        except Exception:
            raise ErroProvedor("credencial_invalida") from None
        if not chave:
            raise ErroProvedor("provedor_sem_chave")

        return fabrica, chave
