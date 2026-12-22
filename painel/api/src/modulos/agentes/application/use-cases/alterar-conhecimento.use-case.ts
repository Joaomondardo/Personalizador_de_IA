import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao, ErroValidacao, type ProblemaCampo } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { ConhecimentoApi } from '../../../conhecimento/application/api/conhecimento.api';
import { PerfisApi } from '../../../perfis/application/api/perfis.api';
import { hashRascunho, ordenarVinculos, type VinculoBaseAgente } from '../../domain/hash';
import { escopoDaEmpresa, exigirEscrita } from '../permissoes';
import { ServicoAgente } from '../services/servico-agente';
import type { DetalheAgente } from './dto';
import { ObterAgenteUseCase } from './obter-agente.use-case';
import { recusarViolacoes } from './alterar-rascunho.use-case';

export interface EntradaConhecimento {
  vinculos: Array<{ baseId: string; revisaoId?: string }>;
  revisaoBase?: number;
}

const MOTIVO: Record<string, string> = {
  BASE_INEXISTENTE: 'Não encontramos esta base de conhecimento.',
  BASE_ARQUIVADA: 'Esta base está arquivada e não aceita novos vínculos.',
  REVISAO_INEXISTENTE: 'Não encontramos esta revisão da base.',
  REVISAO_DE_OUTRA_BASE: 'Esta revisão não pertence à base informada.',
};

/**
 * `PUT /agents/:id/knowledge`: substitui os vínculos do rascunho. Sem `revisaoId`, vale a revisão atual da base, mas só em
 * vínculo novo ou que já está nela: trocar a revisão de um vínculo existente é escolha explícita (400 `REVISAO_DA_BASE_OBRIGATORIA`).
 */
@Injectable()
export class AlterarConhecimentoUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly transacao: Transacao,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
    @Inject(ConhecimentoApi) private readonly conhecimento: ConhecimentoApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly obter: ObterAgenteUseCase,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, entrada: EntradaConhecimento): Promise<{ revisao: number; agente: DetalheAgente }> {
    exigirEscrita(ctx0);
    const ctx = escopoDaEmpresa(ctx0);
    const repo = this.servico.repositorio;

    const revisao = await this.transacao.executar(ctx, async (t) => {
      const agente = await this.servico.exigirAgente(ctx, agenteId, { bloquear: true }, t);
      this.servico.exigirNaoArquivado(agente);
      const perfil = await this.servico.exigirPerfil(ctx, agente, t);

      const validacao = this.perfis.validarPatch(perfil, ctx.papel, { 'conhecimento.bases': entrada.vinculos }, agente.rascunho as unknown as Record<string, unknown>);
      if (!validacao.ok) recusarViolacoes(validacao.violacoes, ctx.ehUpp);

      const revisaoAtual = await repo.contarRevisoesRascunho(ctx, agente.id, t);
      if (entrada.revisaoBase !== undefined && entrada.revisaoBase !== revisaoAtual) {
        throw new ErroAplicacao('RASCUNHO_DESATUALIZADO', 'Este agente foi alterado por outra pessoa. Atualize a tela para ver a versão mais recente.', 409, { revisaoAtual });
      }

      const problemas: ProblemaCampo[] = [];
      const vistos = new Set<string>();
      entrada.vinculos.forEach((v, i) => {
        if (vistos.has(v.baseId)) problemas.push({ campo: `vinculos.${i}.baseId`, mensagem: 'Esta base já está vinculada.' });
        vistos.add(v.baseId);
      });
      if (problemas.length) throw new ErroValidacao('Confira as bases escolhidas.', problemas);

      const existentes = await repo.obterVinculos(ctx, agente.id, t);
      const existentePorBase = new Map(existentes.map((v) => [v.baseId, v.revisaoId]));
      const cartoes = entrada.vinculos.some((v) => !v.revisaoId) ? await this.conhecimento.listarParaSelecao(ctx, undefined, t) : [];
      const atualPorBase = new Map(cartoes.map((c) => [c.baseId, c.revisaoAtualId]));

      const trocaImplicita = entrada.vinculos.some((v) => {
        const fixada = existentePorBase.get(v.baseId);
        const atual = atualPorBase.get(v.baseId);
        return !v.revisaoId && fixada !== undefined && atual !== undefined && fixada !== atual;
      });
      // Textos aprovados pelo João em 21/12 (docs/especificacoes/dev-363-produtos-na-base.md, seção 7).
      if (trocaImplicita) throw new ErroAplicacao('REVISAO_DA_BASE_OBRIGATORIA', 'Escolha a revisão que o agente vai usar.', 400);

      const novos: VinculoBaseAgente[] = [];
      const aValidar: Array<{ i: number; vinculo: VinculoBaseAgente }> = [];
      entrada.vinculos.forEach((v, i) => {
        const revisaoId = v.revisaoId ?? atualPorBase.get(v.baseId);
        if (!revisaoId) {
          problemas.push({ campo: `vinculos.${i}.baseId`, mensagem: 'Esta base não existe, está arquivada ou ainda não tem conteúdo.' });
          return;
        }
        const vinculo = { baseId: v.baseId, revisaoId };
        novos.push(vinculo);
        // Vínculo que já existia e segue igual não é revalidado: a base pode ter sido arquivada depois e o vínculo só fica marcado.
        if (existentePorBase.get(v.baseId) !== revisaoId) aValidar.push({ i, vinculo });
      });
      if (aValidar.length) {
        const resultados = await this.conhecimento.validarRevisoes(ctx, aValidar.map((a) => a.vinculo), t);
        resultados.forEach((r, k) => {
          if (!r.valido) problemas.push({ campo: `vinculos.${aValidar[k]!.i}.baseId`, mensagem: MOTIVO[r.motivo ?? ''] ?? 'Base inválida.' });
        });
      }
      if (problemas.length) throw new ErroValidacao('Confira as bases escolhidas.', problemas);

      const ordenados = ordenarVinculos(novos);
      const mudou = JSON.stringify(ordenados) !== JSON.stringify(ordenarVinculos(existentes));
      if (!mudou) return revisaoAtual;

      await repo.substituirVinculos(ctx, agente.id, ordenados, t);
      const aviso = await this.servico.calcularAvisoBase(ctx, ordenados, t);
      await repo.atualizarRascunho(ctx, agente.id, { rascunhoHash: hashRascunho(agente.rascunho, ordenados, perfil.objetivos), avisoBase: aviso }, t);
      const numero = await this.servico.registrarRevisao(ctx, agente.id, agente.rascunho, ordenados, 'CONHECIMENTO', t);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'agente.conhecimento_alterado',
          entidade: 'agent',
          entidadeId: agente.id,
          resumo: `Bases de conhecimento do agente alteradas: ${ordenados.length} vinculada(s)`,
          mudancas: { baseIds: ordenados.map((v) => v.baseId), revisao: numero },
        },
        t,
      );
      return numero;
    });
    return { revisao, agente: await this.obter.executar(ctx, agenteId) };
  }
}
