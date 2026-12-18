import type { SaidaMotor } from '../execucao';

/** Modelo registrado no consumo quando o motor não respondeu (`modelo` é obrigatório na tabela). */
export const MODELO_INDISPONIVEL = 'indisponivel';

/** Resultado padrão de motor fora do ar, timeout, 5xx ou resposta fora do contrato (spec 6.7). */
export function saidaErroInterno(duracaoMs: number): SaidaMotor {
  return {
    status: 'falha',
    resposta: '',
    acoes: [],
    fontes: [],
    consumo: { modelo: MODELO_INDISPONIVEL, tokensEntrada: 0, tokensSaida: 0, tokensEntradaCache: 0, chamadasModelo: 0, duracaoMs },
    codigoFalha: 'erro_interno',
    demonstracao: false,
    detalhes: null,
  };
}
