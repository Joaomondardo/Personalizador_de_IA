import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroValidacao } from '../../../../compartilhado/domain/erros';
import { PerfisApi } from '../../../perfis/application/api/perfis.api';
import { normalizarConfig } from '../../domain/config-padrao';
import type { Codificacao, MetodoContagem } from '../../domain/services/contagem-tokens';
import type { Detalhamento } from '../../domain/services/estimativa-consumo';
import { escopoDaEmpresa } from '../permissoes';
import { AvaliadorAgente } from '../services/avaliador-agente';
import { EstimadorConsumo } from '../services/estimador-consumo';
import { ServicoAgente } from '../services/servico-agente';
import { recusarViolacoes } from './alterar-rascunho.use-case';

/** Resposta de `POST /agents/:id/token-estimate`: só números e códigos, nunca texto de prompt, regra, ferramenta ou trecho. */
export interface RespostaEstimativa {
  simples: { estimativa: number; voltas: number };
  comAcoes: { estimativa: number; voltas: number };
  /** Segunda chamada do formatador, à parte e fora da soma. */
  formatacao: number;
  /** Detalhamento da leitura "com ações". */
  detalhamento: Detalhamento;
  /** Tokens de cada campo de texto longo que o perfil deixa o papel ver. */
  porCampo: Record<string, number>;
  /** Como se contou ('tokenizador' ou 'aproximacao'). Não se chama `metodo` para não colidir com o método do perfil, invisível ao cliente. */
  formaDeContagem: MetodoContagem;
  codificacao: Codificacao | null;
  versaoEstimador: number;
}

/**
 * `POST /agents/:id/token-estimate`: estima o consumo por mensagem do rascunho de agora, com o patch NÃO salvo opcional aplicado só em memória
 * (mesma validação do PATCH do rascunho). Não grava nada e não chama o modelo. `null` = estimativa indisponível (o editor segue normalmente).
 */
@Injectable()
export class EstimarConsumoUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly avaliador: AvaliadorAgente,
    private readonly estimador: EstimadorConsumo,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, entrada: { rascunho?: Record<string, unknown> }): Promise<RespostaEstimativa | null> {
    const ctx = escopoDaEmpresa(ctx0);
    const catalogos = await this.avaliador.carregarCatalogos(ctx);
    const agente = await this.servico.exigirAgente(ctx, agenteId, {});
    const perfil = await this.servico.exigirPerfil(ctx, agente);
    const vinculos = await this.servico.repositorio.obterVinculos(ctx, agente.id);

    let rascunho = agente.rascunho;
    const patch = entrada.rascunho ?? {};
    if (Object.keys(patch).length) {
      if (Object.keys(patch).includes('conhecimento.bases')) {
        throw new ErroValidacao('Os vínculos de base têm rota própria.', [{ campo: 'conhecimento.bases', mensagem: 'Use PUT /agents/:id/knowledge.' }]);
      }
      const atual = agente.rascunho as unknown as Record<string, unknown>;
      const validacao = this.perfis.validarPatch(perfil, ctx.papel, patch, atual);
      if (!validacao.ok) recusarViolacoes(validacao.violacoes, ctx.ehUpp);
      rascunho = normalizarConfig(this.perfis.aplicarPatch(perfil, ctx.papel, atual, patch));
    }

    const avaliacao = await this.avaliador.avaliar(ctx, { ...agente, rascunho }, vinculos, catalogos, undefined, perfil);
    const dadosEmpresa = await this.estimador.carregarDadosEmpresa(ctx);
    const r = this.estimador.estimar(avaliacao, dadosEmpresa);
    if (!r) return null;

    const visiveis = this.perfis.projetarParaPapel(perfil, ctx.papel).permissoes;
    // Campo que o perfil esconde do papel não revela o próprio tamanho (a Upp vê todos).
    const porCampo = Object.fromEntries(Object.entries(r.porCampo).filter(([campo]) => ctx.ehUpp || campo in visiveis));
    return {
      simples: { estimativa: r.simples.estimativa, voltas: r.simples.voltas },
      comAcoes: { estimativa: r.comAcoes.estimativa, voltas: r.comAcoes.voltas },
      formatacao: r.formatacao,
      detalhamento: r.comAcoes.detalhamento,
      porCampo,
      formaDeContagem: r.metodo,
      codificacao: r.codificacao,
      versaoEstimador: r.versaoEstimador,
    };
  }
}
