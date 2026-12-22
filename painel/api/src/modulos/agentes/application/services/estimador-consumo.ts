import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { codificacaoDoModelo } from '../../domain/services/contagem-tokens';
import { type EstimativaConsumo, estimarConsumoPorMensagem, prepararPromptParaContagem } from '../../domain/services/estimativa-consumo';
import { MARCADOR_DADOS_EMPRESA, MARCADOR_DATA_HORA, MARCADOR_NOME_EMPRESA, MARCADOR_PUBLICO_ALVO, type DadosEmpresaDoPrompt } from '../../domain/services/prompt-compiler';
import { CODIFICADOR_TOKENS, type CodificadorTokens } from '../ports/codificador-tokens.port';
import { DadosEmpresaPromptUseCase } from '../use-cases/dados-empresa-prompt.use-case';
import type { Avaliacao } from './avaliador-agente';

/**
 * Estimativa de consumo por mensagem a partir de uma avaliação já feita (prompt compilado e manifesto). É só informação: não há limite,
 * aviso nem confirmação por causa dela (decisão do João, 19/12/2026). Só CPU: o único I/O é a leitura dos
 * dados da empresa, que o chamador pode fazer antes de abrir transação (`carregarDadosEmpresa`). Nunca lança: falha vira `null`
 * (estimativa indisponível), e quem chama segue sem ela (critério 15 da spec).
 */
@Injectable()
export class EstimadorConsumo {
  constructor(
    @Inject(CODIFICADOR_TOKENS) private readonly codificador: CodificadorTokens,
    private readonly dadosEmpresa: DadosEmpresaPromptUseCase,
  ) {}

  /**
   * Dados da empresa para o prompt. Falha de leitura = sem dados (a estimativa sai um pouco menor, não falha). Usa o RASCUNHO dos dados
   * da empresa (DEV-364, EMP-4): a estimativa do editor acompanha o que o chat de teste usa.
   */
  async carregarDadosEmpresa(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<DadosEmpresaDoPrompt> {
    try {
      return await this.dadosEmpresa.executar(ctx, 'rascunho', undefined, t);
    } catch {
      return { dados: '', publicoAlvo: '' };
    }
  }

  estimar(avaliacao: Avaliacao, dadosEmpresa: DadosEmpresaDoPrompt): EstimativaConsumo | null {
    try {
      const execucao = avaliacao.compilacao.execucao;
      const modelo = { provedorTipo: execucao.provedor_tipo, id: execucao.modelo };
      const prompt = prepararPromptParaContagem(
        avaliacao.compilacao.prompt,
        { dataHora: MARCADOR_DATA_HORA, dadosEmpresa: MARCADOR_DADOS_EMPRESA, publicoAlvo: MARCADOR_PUBLICO_ALVO, nomeEmpresa: MARCADOR_NOME_EMPRESA },
        dadosEmpresa,
      );
      return estimarConsumoPorMensagem({
        config: avaliacao.config,
        execucao,
        prompt,
        modelo,
        codificadores: this.codificador.para(codificacaoDoModelo(modelo.provedorTipo, modelo.id)),
        temBaseVinculada: avaliacao.vinculos.length > 0,
      });
    } catch {
      return null;
    }
  }
}
