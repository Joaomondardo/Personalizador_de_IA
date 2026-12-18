import type { FormatacaoTeste } from '../teste';

/**
 * Estado da formatação que o chat de teste mostra. O status vem do motor. Quando o agente transferiu ou concluiu, a resposta é só a despedida
 * (uma mensagem fixa, que não passa pelo formatador): não há "formatação não aplicada" a avisar, então o sinal sai como `desligada` (a tela só
 * avisa em `ignorada` e `falhou`). Sem informação legível do motor também vale `desligada`: a resposta saiu em uma mensagem só.
 */
export function formatacaoDoChatDeTeste(doMotor: FormatacaoTeste | null | undefined, encerrou: boolean): FormatacaoTeste {
  if (encerrou || !doMotor) return { status: 'desligada', motivo: null };
  return doMotor;
}
