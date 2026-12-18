"""Prazos de retenção da memória das conversas (decisão do dono do produto, pendência P8 da spec).

Todo prazo do motor sobre memória mora aqui. O modo de cada thread é o de `domain/conversa.modo_memoria_efetivo`.
"""

from __future__ import annotations

from datetime import timedelta

from .tipos import MEMORIA_CONTATO, MEMORIA_SESSAO, MEMORIA_TESTE

# Por contato: o agente lembra por 30 dias desde a última mensagem.
PRAZO_MEMORIA_CONTATO = timedelta(days=30)
# Por sessão: a memória acaba com o atendimento; 24 h sem mensagem é a rede de segurança para o que não foi encerrado.
PRAZO_MEMORIA_SESSAO = timedelta(hours=24)
# Chat de teste da Upp.
PRAZO_MEMORIA_TESTE = timedelta(hours=24)

PRAZO_POR_MODO: dict[str, timedelta] = {
    MEMORIA_CONTATO: PRAZO_MEMORIA_CONTATO,
    MEMORIA_SESSAO: PRAZO_MEMORIA_SESSAO,
    MEMORIA_TESTE: PRAZO_MEMORIA_TESTE,
}

# A limpeza roda a cada hora e apaga em lotes.
INTERVALO_LIMPEZA_S = 3600.0
LOTE_LIMPEZA = 200

# Ações que encerram o atendimento (nomes do gateway). Com sucesso real, a memória por sessão é apagada na hora.
ACOES_QUE_ENCERRAM = frozenset({"transferir_atendimento", "concluir_atendimento"})  # = TRANSFERIR_ATENDIMENTO e CONCLUIR_ATENDIMENTO de tipos.py
