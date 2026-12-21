import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { PerfisApi, respostasPeloId } from '../../../perfis/application/api/perfis.api';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { normalizarConfig } from '../../domain/config-padrao';
import { travadasComoNaVersao } from '../../domain/habilidades-do-objetivo';
import { hashRascunho, ordenarVinculos, type VinculoBaseAgente } from '../../domain/hash';
import { compararConfigs } from '../../domain/services/comparar-configs';
import { descongelarConfig } from '../../domain/services/config-versao';
import { escopoDaEmpresa, exigirEscrita } from '../permissoes';
import { exigirRevisaoDaTela } from '../services/revisao-da-tela';
import { ServicoAgente } from '../services/servico-agente';
import type { DetalheAgente } from './dto';
import { ObterAgenteUseCase } from './obter-agente.use-case';

export interface ResultadoRestauracao {
  /** Campos visíveis ao papel que não foram copiados da versão (perfil mudou depois). */
  camposNaoRestaurados: Array<{ campo: string; motivo: 'SOMENTE_LEITURA' | 'LIMITE_EXCEDIDO' }>;
  /** Quantos campos internos (ocultos ao cliente) ficaram como estavam; sem nomes. */
  camposInternosNaoRestaurados: number;
  /** Bases da versão que estão arquivadas: o vínculo volta como estava e impede publicar até ser trocado ou removido (DEV-363, regra 9). */
  vinculosIndisponiveis: Array<{ baseId: string; baseNome: string; motivo: 'BASE_ARQUIVADA' }>;
}

/**
 * `POST /agents/:id/versions/:n/restore`: copia a configuração e as bases da versão para o RASCUNHO.
 * Não publica; a versão publicada segue atendendo. O rascunho anterior fica guardado nas revisões
 * (cada alteração já gravou a sua) e a restauração entra como mais uma revisão. O teste volta a ser exigido.
 */
@Injectable()
export class RestaurarVersaoUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly transacao: Transacao,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly obter: ObterAgenteUseCase,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, numero: number, entrada: { confirmar?: boolean; revisaoBase: number }): Promise<DetalheAgente & ResultadoRestauracao> {
    exigirEscrita(ctx0);
    const ctx = escopoDaEmpresa(ctx0);
    const repo = this.servico.repositorio;

    const naoRestaurados: Array<{ campo: string; motivo: 'SOMENTE_LEITURA' | 'LIMITE_EXCEDIDO' }> = [];
    let internos = 0;
    let basesDaVersao = new Set<string>();
    await this.transacao.executar(ctx, async (t) => {
      const agente = await this.servico.exigirAgente(ctx, agenteId, { bloquear: true }, t);
      // Mesma conferência e mesma trava da publicação, antes de qualquer outra coisa: tela velha não substitui o que outra aba ou pessoa gravou.
      const revisaoAtual = await exigirRevisaoDaTela(repo, ctx, agente.id, entrada.revisaoBase, 'restaurar', t);
      this.servico.exigirNaoArquivado(agente);
      const versao = await repo.obterVersaoPorNumero(ctx, agenteId, numero, t);
      if (!versao) throw new ErroNaoEncontrado('Não encontramos esta versão do agente.', 'VERSAO_NAO_ENCONTRADA');

      // Substituir trabalho ainda não publicado exige confirmação (spec 3.1); o que já está publicado não se perde.
      let comTrabalhoNaoPublicado: boolean;
      if (agente.versaoPublicadaId) {
        const vigente = await repo.obterVersaoPorId(ctx, agente.versaoPublicadaId, t);
        const frozen = vigente ? descongelarConfig(vigente.config) : null;
        const hashVigente = frozen ? (frozen.meta?.rascunhoHash ?? hashRascunho(frozen.config, frozen.vinculos)) : null;
        comTrabalhoNaoPublicado = hashVigente !== agente.rascunhoHash;
      } else {
        comTrabalhoNaoPublicado = revisaoAtual > 1;
      }
      if (comTrabalhoNaoPublicado && !entrada.confirmar) {
        throw new ErroConflito('O rascunho atual tem alterações que ainda não foram publicadas e será substituído. Confirme para continuar.', 'CONFIRMACAO_NECESSARIA');
      }

      const daVersao = descongelarConfig(versao.config);
      basesDaVersao = new Set(daVersao.vinculos.map((v) => v.baseId));
      let config = daVersao.config;
      let ordenados = ordenarVinculos(daVersao.vinculos);
      if (!ctx.ehUpp) {
        // Cliente só recupera o que o perfil deixa ele editar HOJE: o que a Upp mudou depois (oculto, leitura, limite) fica como está no rascunho.
        const perfil = await this.servico.exigirPerfil(ctx, agente, t);
        const atuais = await repo.obterVinculos(ctx, agente.id, t);
        const plano = (c: unknown, v: VinculoBaseAgente[]) => ({ ...(c as Record<string, unknown>), conhecimento: { bases: v } });
        let atual = plano(normalizarConfig(agente.rascunho), atuais);
        const dif = compararConfigs(atual, plano(config, ordenados));
        // O objetivo volta (o cliente pode mudá-lo): a habilidade travada que o segue volta junto, antes de conferir o resto das ações.
        const comObjetivo = dif.some((d) => d.campo === 'objetivo.id' && this.perfis.validarPatch(perfil, ctx.papel, { [d.campo]: d.para }, atual).ok);
        let rascunho = agente.rascunho as unknown as Record<string, unknown>;
        if (comObjetivo) {
          const base = normalizarConfig(agente.rascunho);
          const ativas = travadasComoNaVersao(base.habilidades.ativas, config.habilidades.ativas, perfil.habilidades);
          rascunho = { ...base, habilidades: { ...base.habilidades, ativas } };
          atual = plano(rascunho, atuais);
        }
        const permitido: Record<string, unknown> = {};
        let restauraBases = false;
        for (const d of compararConfigs(atual, plano(config, ordenados))) {
          const r = this.perfis.validarPatch(perfil, ctx.papel, { [d.campo]: d.para }, atual);
          if (r.ok) {
            if (d.campo === 'conhecimento.bases') restauraBases = true;
            else permitido[d.campo] = d.para;
          } else if (r.violacoes.some((v) => v.motivo === 'OCULTO')) {
            internos++;
          } else {
            naoRestaurados.push({ campo: d.campo, motivo: r.violacoes[0]?.motivo === 'LIMITE_EXCEDIDO' ? 'LIMITE_EXCEDIDO' : 'SOMENTE_LEITURA' });
          }
        }
        config = normalizarConfig(this.perfis.aplicarPatch(perfil, ctx.papel, rascunho, permitido));
        ordenados = restauraBases ? ordenados : ordenarVinculos(atuais);
      }
      // Versão gravada antes de 21/12 guarda a opção escolhida pelo texto: ao voltar para o rascunho, passa a guardar o id (o hash não muda).
      const { perfil: perfilDoAgente } = await this.servico.perfilParaLeitura(ctx, agente, t);
      config = { ...config, objetivo: { ...config.objetivo, respostas: respostasPeloId(perfilDoAgente.objetivos, config.objetivo) } };
      const nome = config.identidade.nome.trim() || agente.nome;
      await repo.substituirVinculos(ctx, agente.id, ordenados, t);
      const aviso = await this.servico.calcularAvisoBase(ctx, ordenados, t);
      await repo.atualizarRascunho(
        ctx,
        agente.id,
        { rascunho: config, rascunhoHash: hashRascunho(config, ordenados, perfilDoAgente.objetivos), nome, rascunhoOrigemVersaoId: versao.id, testeHash: null, avisoBase: aviso },
        t,
      );
      const revisao = await this.servico.registrarRevisao(ctx, agente.id, config, ordenados, 'RESTAURACAO', t, versao.id);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'agente.versao_restaurada',
          entidade: 'agent',
          entidadeId: agente.id,
          resumo: `Versão ${numero} do agente copiada para o rascunho`,
          mudancas: { versao: numero, revisao, substituiuRascunho: comTrabalhoNaoPublicado, naoRestaurados: naoRestaurados.length + internos },
        },
        t,
      );
    });
    const detalhe = await this.obter.executar(ctx, agenteId);
    // `alertasBase` já vem vazio quando o papel não vê as bases do agente.
    const vinculosIndisponiveis = detalhe.alertasBase.flatMap(({ baseId, baseNome, motivo }) => (motivo === 'BASE_ARQUIVADA' && basesDaVersao.has(baseId) ? [{ baseId, baseNome, motivo }] : []));
    // Campo interno (oculto ao cliente) só entra como contagem: o nome não vaza.
    return { ...detalhe, vinculosIndisponiveis, camposNaoRestaurados: naoRestaurados, camposInternosNaoRestaurados: internos };
  }
}
