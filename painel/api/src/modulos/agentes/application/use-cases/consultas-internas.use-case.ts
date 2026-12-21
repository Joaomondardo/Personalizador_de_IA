import { Inject, Injectable } from '@nestjs/common';
import { problemaPadraoDosPadroes } from '../../../../compartilhado/domain/mensagem-problema';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { nomeQueAssina } from '../../../../compartilhado/domain/assinatura';
import { configAcoesDe } from '../../../../compartilhado/domain/config-acoes';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { AgenteResolvido, ModoSnapshot, ResumoAgente, SnapshotAcao, VersaoPublicada } from '../../domain/agente';
import { descongelarConfig } from '../../domain/services/config-versao';
import { identidadeDoTeste } from '../../domain/services/identidade-do-teste';
import type { VersaoRegistro } from '../../domain/registros';
import { escopoDaEmpresa } from '../permissoes';
import { ServicoAgente } from '../services/servico-agente';
import { PerfisApi } from '../../../perfis/application/api/perfis.api';
import { DadosEmpresaPromptUseCase } from './dados-empresa-prompt.use-case';

const paraVersaoPublicada = (v: VersaoRegistro): VersaoPublicada => ({
  versaoId: v.id,
  numero: v.numero,
  agenteId: v.agentId,
  tenantId: v.tenantId,
  hash: v.hash,
  config: descongelarConfig(v.config).config,
  promptCompilado: v.promptCompilado,
  execucao: v.execucao,
});

/** Consultas de leitura que outros módulos fazem pela `AgentesApi` (webhook, gateway de ações, atendimento). */
@Injectable()
export class ConsultasInternasUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly dadosEmpresa: DadosEmpresaPromptUseCase,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
  ) {}

  async versaoPublicada(ctx0: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<VersaoPublicada | null> {
    const ctx = escopoDaEmpresa(ctx0);
    const repo = this.servico.repositorio;
    const agente = await repo.obter(ctx, agenteId, {}, t);
    if (!agente || agente.status === 'ARQUIVADO' || !agente.versaoPublicadaId) return null;
    const versao = await repo.obterVersaoPorId(ctx, agente.versaoPublicadaId, t);
    if (!versao) return null;
    return { ...paraVersaoPublicada(versao), problemaPadraoDoModelo: await this.problemaPadrao(ctx, agente.profileId, t) };
  }

  /**
   * Mensagem de problema padrão ATUAL do modelo do agente (agentes publicados antes do PR #50 têm a mensagem vazia na versão; o rascunho do
   * chat de teste também pode estar vazio). Uma falha ao ler o perfil não derruba o atendimento nem o teste: sem o padrão, vale o texto fixo.
   */
  private async problemaPadrao(ctx: ContextoAcesso, perfilId: string, t?: TransacaoCtx): Promise<string | null> {
    try {
      return problemaPadraoDosPadroes((await this.perfis.obterPerfil(ctx, perfilId, t))?.padroes);
    } catch {
      return null;
    }
  }

  /** Mesmo texto padrão, a partir do agente (usado pelo chat de teste, que não tem a versão publicada). `null` se o agente não existe na empresa. */
  async problemaPadraoDoModelo(ctx0: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<string | null> {
    const ctx = escopoDaEmpresa(ctx0);
    const agente = await this.servico.repositorio.obter(ctx, agenteId, {}, t);
    return agente ? this.problemaPadrao(ctx, agente.profileId, t) : null;
  }

  async resumos(ctx0: ContextoAcesso, agenteIds: string[], t?: TransacaoCtx): Promise<ResumoAgente[]> {
    const ctx = escopoDaEmpresa(ctx0);
    const unicos = [...new Set(agenteIds)];
    const agentes = await Promise.all(unicos.map((id) => this.servico.repositorio.obter(ctx, id, {}, t)));
    return agentes
      .filter((a): a is NonNullable<typeof a> => a !== null)
      .map((a) => ({ agenteId: a.id, nome: a.nome, status: a.status, versaoPublicadaId: a.versaoPublicadaId, webhookGeradoEm: a.webhookId ? a.webhookGeradoEm : null }));
  }

  /** Leitura de `teste_hash`: vale só para a identidade de comportamento informada (a do rascunho de agora) com o rascunho da empresa de agora (EMP-4). */
  async testeValidoPara(ctx0: ContextoAcesso, agenteId: string, identidade: string, t?: TransacaoCtx): Promise<boolean> {
    const ctx = escopoDaEmpresa(ctx0);
    const agente = await this.servico.repositorio.obter(ctx, agenteId, {}, t);
    if (agente === null || agente.status === 'ARQUIVADO' || agente.testeHash === null) return false;
    return agente.testeHash === identidadeDoTeste(identidade, await this.dadosEmpresa.impressaoDoRascunho(ctx, t));
  }

  /** P6: agente não arquivado ligado ao canal. O chamador decide por `status` e `versaoPublicadaId` se responde. */
  /** Webhook por agente: roda em escopo global de sistema (sem empresa ainda); o chamador reentra em escopo de tenant depois. */
  async resolverPorWebhook(ctx: ContextoAcesso, webhookId: string, t?: TransacaoCtx): Promise<AgenteResolvido | null> {
    const agente = await this.servico.repositorio.obterPorWebhook(ctx, webhookId, t);
    return agente
      ? {
          agenteId: agente.id,
          tenantId: agente.tenantId,
          status: agente.status,
          versaoPublicadaId: agente.versaoPublicadaId,
          canalTipo: agente.canalTipo,
        }
      : null;
  }

  /**
   * Só o modo produção (`agent_versions`). `test_snapshots` é do módulo `teste`: para `modo = 'teste'` devolve `null`
   * e quem chama (módulo `acoes`) deve perguntar ao `TesteApi`.
   */
  async snapshotParaAcao(ctx0: ContextoAcesso, snapshotId: string, modo: ModoSnapshot, t?: TransacaoCtx): Promise<SnapshotAcao | null> {
    if (modo !== 'producao') return null;
    const ctx = escopoDaEmpresa(ctx0);
    const versao = await this.servico.repositorio.obterVersaoPorId(ctx, snapshotId, t);
    if (!versao) return null;
    const { config } = descongelarConfig(versao.config);
    const agente = await this.servico.repositorio.obter(ctx, versao.agentId, {}, t);
    if (!agente) return null;
    return {
      snapshotId: versao.id,
      modo: 'producao',
      tenantId: versao.tenantId,
      agenteId: versao.agentId,
      canalTipo: agente.canalTipo,
      habilidades: versao.execucao.habilidades,
      assinatura: nomeQueAssina(config.identidade),
      configAcoes: configAcoesDe(config),
      respostas: config.objetivo.respostas,
    };
  }
}
