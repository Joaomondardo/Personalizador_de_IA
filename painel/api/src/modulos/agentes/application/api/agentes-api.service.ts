import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { AgenteResolvido, ModoSnapshot, ResumoAgente, SnapshotAcao, SnapshotCompilado, VersaoPublicada } from '../../domain/agente';
import type { ContatoParaPrompt, DadosEmpresaDoPrompt } from '../../domain/services/prompt-compiler';
import { CompilarRascunhoUseCase } from '../use-cases/compilar-rascunho.use-case';
import { ConsultasInternasUseCase } from '../use-cases/consultas-internas.use-case';
import { DadosEmpresaPromptUseCase } from '../use-cases/dados-empresa-prompt.use-case';
import { RegistrarTesteValidoUseCase } from '../use-cases/registrar-teste-valido.use-case';
import type { AgentesApi, FonteDadosEmpresa } from './agentes.api';

@Injectable()
export class AgentesApiService implements AgentesApi {
  constructor(
    private readonly compilar: CompilarRascunhoUseCase,
    private readonly consultas: ConsultasInternasUseCase,
    private readonly teste: RegistrarTesteValidoUseCase,
    private readonly dadosEmpresa: DadosEmpresaPromptUseCase,
  ) {}

  compilarRascunho(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<SnapshotCompilado> {
    return this.compilar.executar(ctx, agenteId, t);
  }

  obterVersaoPublicada(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<VersaoPublicada | null> {
    return this.consultas.versaoPublicada(ctx, agenteId, t);
  }

  obterAgentePorWebhook(ctx: ContextoAcesso, webhookId: string, t?: TransacaoCtx): Promise<AgenteResolvido | null> {
    return this.consultas.resolverPorWebhook(ctx, webhookId, t);
  }

  obterResumos(ctx: ContextoAcesso, agenteIds: string[], t?: TransacaoCtx): Promise<ResumoAgente[]> {
    return this.consultas.resumos(ctx, agenteIds, t);
  }

  obterSnapshotParaAcao(ctx: ContextoAcesso, snapshotId: string, modo: ModoSnapshot, t?: TransacaoCtx): Promise<SnapshotAcao | null> {
    return this.consultas.snapshotParaAcao(ctx, snapshotId, modo, t);
  }

  registrarTesteValido(ctx: ContextoAcesso, agenteId: string, identidadeTestada: string, t?: TransacaoCtx, impressaoEmpresa?: string): Promise<boolean> {
    return this.teste.executar(ctx, agenteId, identidadeTestada, t, impressaoEmpresa);
  }

  problemaPadraoDoModelo(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<string | null> {
    return this.consultas.problemaPadraoDoModelo(ctx, agenteId, t);
  }

  impressaoEmpresaDoTeste(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<string> {
    return this.dadosEmpresa.impressaoDoRascunho(ctx, t);
  }

  testeValidoPara(ctx: ContextoAcesso, agenteId: string, identidade: string, t?: TransacaoCtx): Promise<boolean> {
    return this.consultas.testeValidoPara(ctx, agenteId, identidade, t);
  }

  dadosEmpresaParaExecucao(ctx: ContextoAcesso, fonte: FonteDadosEmpresa, contato?: ContatoParaPrompt | null, t?: TransacaoCtx, agora?: Date): Promise<DadosEmpresaDoPrompt> {
    return this.dadosEmpresa.executar(ctx, fonte, contato, t, agora);
  }
}
