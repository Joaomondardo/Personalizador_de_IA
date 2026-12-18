import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { PerfisApi, type PerfilAgente } from '../../../perfis/application/api/perfis.api';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { converterCrmLegado, converterHabilidadesRetiradas, HABILIDADE_CRIAR_CARD } from '../../../../compartilhado/domain/config-acoes';
import { normalizarRascunho } from '../../domain/config-padrao';
import { hashRascunho, ordenarVinculos, type VinculoBaseAgente } from '../../domain/hash';
import { compararConfigs } from '../../domain/services/comparar-configs';
import { descongelarConfig } from '../../domain/services/config-versao';
import { escopoDaEmpresa, exigirEscrita } from '../permissoes';
import { ServicoAgente } from '../services/servico-agente';
import type { DetalheAgente } from './dto';
import { ObterAgenteUseCase } from './obter-agente.use-case';

export interface ResultadoRestauracao {
  /** Campos visíveis ao papel que não foram copiados da versão (perfil mudou depois). */
  camposNaoRestaurados: Array<{ campo: string; motivo: 'SOMENTE_LEITURA' | 'LIMITE_EXCEDIDO' }>;
  /** Quantos campos internos (ocultos ao cliente) ficaram como estavam; sem nomes. */
  camposInternosNaoRestaurados: number;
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

  async executar(ctx0: ContextoAcesso, agenteId: string, numero: number, entrada: { confirmar?: boolean }): Promise<DetalheAgente & ResultadoRestauracao> {
    exigirEscrita(ctx0);
    const ctx = escopoDaEmpresa(ctx0);
    const repo = this.servico.repositorio;

    const naoRestaurados: Array<{ campo: string; motivo: 'SOMENTE_LEITURA' | 'LIMITE_EXCEDIDO' }> = [];
    let internos = 0;
    await this.transacao.executar(ctx, async (t) => {
      const agente = await this.servico.exigirAgente(ctx, agenteId, { bloquear: true }, t);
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
        comTrabalhoNaoPublicado = (await repo.contarRevisoesRascunho(ctx, agenteId, t)) > 1;
      }
      if (comTrabalhoNaoPublicado && !entrada.confirmar) {
        throw new ErroConflito('O rascunho atual tem alterações que ainda não foram publicadas e será substituído. Confirme para continuar.', 'CONFIRMACAO_NECESSARIA');
      }

      const daVersao = descongelarConfig(versao.config);
      // Versão antiga com `transferir_atendimento`: vira as duas habilidades novas (o rascunho nunca guarda a retirada; a versão fica como foi publicada).
      let habilidades = converterHabilidadesRetiradas(daVersao.config.habilidades);
      // Versão antiga do CRM (manifesto sem `acoes_por_habilidade`: "Registrar no CRM" liberava as quatro ações): liga mover, anotar e marcar resultado
      // além de criar, só as que a versão permitia e que o perfil libera hoje. Versão do formato novo fica como foi publicada.
      let perfilDoAgente: PerfilAgente | null = null;
      if (versao.execucao?.acoes_por_habilidade !== true && habilidades.ativas.includes(HABILIDADE_CRIAR_CARD)) {
        perfilDoAgente = await this.servico.exigirPerfil(ctx, agente, t);
        const liberadas = this.perfis.projetarParaPapel(perfilDoAgente, ctx.papel).habilidades;
        habilidades = converterCrmLegado(habilidades, (chave) => liberadas[chave] === 'edicao');
      }
      let config = { ...daVersao.config, habilidades };
      let ordenados = ordenarVinculos(daVersao.vinculos);
      if (!ctx.ehUpp) {
        // Cliente só recupera o que o perfil deixa ele editar HOJE: o que a Upp mudou depois (oculto, leitura, limite) fica como está no rascunho.
        const perfil = perfilDoAgente ?? (await this.servico.exigirPerfil(ctx, agente, t));
        const atuais = await repo.obterVinculos(ctx, agente.id, t);
        const plano = (c: unknown, v: VinculoBaseAgente[]) => ({ ...(c as Record<string, unknown>), conhecimento: { bases: v } });
        const atual = plano(normalizarRascunho(agente.rascunho), atuais);
        const dif = compararConfigs(atual, plano(config, ordenados));
        const permitido: Record<string, unknown> = {};
        let restauraBases = false;
        for (const d of dif) {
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
        config = normalizarRascunho(this.perfis.aplicarPatch(perfil, ctx.papel, agente.rascunho as unknown as Record<string, unknown>, permitido));
        ordenados = restauraBases ? ordenados : ordenarVinculos(atuais);
      }
      const nome = config.identidade.nome.trim() || agente.nome;
      await repo.substituirVinculos(ctx, agente.id, ordenados, t);
      const aviso = await this.servico.calcularAvisoBase(ctx, ordenados, t);
      await repo.atualizarRascunho(
        ctx,
        agente.id,
        { rascunho: config, rascunhoHash: hashRascunho(config, ordenados), nome, rascunhoOrigemVersaoId: versao.id, testeHash: null, avisoBase: aviso },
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
    // Campo interno (oculto ao cliente) só entra como contagem: o nome não vaza.
    return { ...(await this.obter.executar(ctx, agenteId)), camposNaoRestaurados: naoRestaurados, camposInternosNaoRestaurados: internos };
  }
}
