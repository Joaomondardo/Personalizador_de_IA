import type { FormatacaoTeste } from '../teste';

/**
 * Estado da formatação de uma resposta do chat de teste quando o motor NÃO devolveu o seu (motor antigo) (a resposta sempre sai em uma mensagem).
 * Sem segundo modelo no manifesto: `desligada`. Com modelo, mas sem formatar: `ignorada` com o código do motivo.
 */
export function decidirFormatacaoTeste(temFormatador: boolean, execucaoFalhou: boolean): FormatacaoTeste {
  if (!temFormatador) return { status: 'desligada', motivo: null };
  return { status: 'ignorada', motivo: execucaoFalhou ? 'sem_resposta' : 'motor_sem_formatador' };
}

/**
 * Estado da formatação que o chat de teste mostra. Quando o agente transferiu ou concluiu, a resposta é só a despedida (uma mensagem fixa, que não passa
 * pelo formatador): não há "formatação não aplicada" a avisar, então o sinal sai como `desligada` (a tela só avisa em `ignorada` e `falhou`). O motor
 * já devolve `ignorada` com o motivo `atendimento_encerrado` nesse caso; um motor antigo devolveria `ignorada` pelo manifesto.
 */
export function formatacaoDoChatDeTeste(doMotor: FormatacaoTeste | null | undefined, opcoes: { encerrou: boolean; temFormatador: boolean; execucaoFalhou: boolean }): FormatacaoTeste {
  if (opcoes.encerrou) return { status: 'desligada', motivo: null };
  return doMotor ?? decidirFormatacaoTeste(opcoes.temFormatador, opcoes.execucaoFalhou);
}
