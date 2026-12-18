/**
 * Valor gravado para o canal Uppchannel em `agents.canal_tipo`, `failed_messages.canal_tipo`, nos payloads dos jobs e nas
 * chaves de idempotência (`atendimento:<agente>:<canal>:<mensagem>`). É um identificador INTERNO e histórico: trocá-lo
 * mudaria as chaves de idempotência de mensagens já recebidas (resposta em dobro numa reentrega) e os índices únicos que
 * o incluem. Nenhuma tela, mensagem, auditoria exibida ou exportação mostra este valor: o rótulo é sempre "Uppchannel".
 */
export const CANAL_UPPCHANNEL_GRAVADO = 'helena' as const;
