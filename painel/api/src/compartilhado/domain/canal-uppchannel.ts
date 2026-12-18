/**
 * Valor interno do canal Uppchannel: é o que fica gravado em `agents.canal_tipo`, `failed_messages.canal_tipo`,
 * `execution_traces.canal_tipo`, nos payloads dos jobs e nas chaves de idempotência (`atendimento:<agente>:<canal>:<mensagem>`),
 * e o que o contrato usa. Em tela, mensagem e documento o nome do produto é "Uppchannel".
 */
export const CANAL_UPPCHANNEL = 'uppchannel' as const;
