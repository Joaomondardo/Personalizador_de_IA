import { Logger } from '@nestjs/common';
import { FUSO_EMPRESA_PADRAO } from '../../../../compartilhado/domain/horario-empresa';
import type { NumerosAtendimentoApi } from '../../../numeros-atendimento/application/api/numeros-atendimento.api';
import { resolverPeriodo } from '../../domain/services/periodo-atividade';
import type { PlanoLerNumeros } from '../../domain/services/regras-acao';
import { type ContextoInterno, recusaDeAcesso, type ResultadoLeitura } from './ler-atividade.estrategia';

const logger = new Logger('Acoes');

/** Lê os números do atendimento da empresa. O acesso é conferido ANTES de qualquer leitura, como em `lerAtividade`. */
export async function lerNumeros(numeros: NumerosAtendimentoApi, plano: PlanoLerNumeros, c: ContextoInterno): Promise<ResultadoLeitura> {
  const recusa = await recusaDeAcesso(plano.quemPode, c);
  if (recusa) return recusa;
  const agora = new Date();
  const periodos = resolverPeriodo(plano.periodo, agora, FUSO_EMPRESA_PADRAO);
  if (!periodos.ok) return { sucesso: false, repetivel: true, detalhe: periodos.detalhe, dados: null };
  try {
    const dados = await numeros.ler(c.ctx, { periodo: periodos.atual, anterior: plano.comparar ? periodos.anterior : null, equipes: plano.equipes, porAtendente: plano.porAtendente, agora });
    return { sucesso: true, detalhe: 'Números do atendimento consultados.', dados: c.demonstracao ? { ...dados, demonstracao: true } : dados };
  } catch (erro) {
    logger.error('Falha ao ler os números do atendimento.', erro instanceof Error ? erro.message : String(erro));
    return {
      sucesso: false,
      detalhe: 'Os números do atendimento não estão disponíveis agora.',
      detalheModelo: 'Os números do atendimento não estão disponíveis agora. Não estime nem invente nenhum número: diga que não conseguiu consultar agora e que a pessoa pode pedir de novo mais tarde.',
      dados: null,
    };
  }
}
