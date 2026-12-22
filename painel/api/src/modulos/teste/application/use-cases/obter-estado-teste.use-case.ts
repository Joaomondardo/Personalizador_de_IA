import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { AgentesApi } from '../../../agentes/application/api/agentes.api';
import { mapearPendencias } from '../../domain/services/pendencias-teste';
import { CONTATO_DE_TESTE, type EstadoTeste } from '../../domain/teste';
import { exigirEmpresaFechada } from '../permissoes';
import { ARMAZEM_MENSAGENS, type ArmazemMensagens } from '../ports/armazem-mensagens.port';
import { TESTE_REPOSITORIO, type TesteRepositorio } from '../ports/teste-repositorio.port';

@Injectable()
export class ObterEstadoTesteUseCase {
  constructor(
    @Inject(AgentesApi) private readonly agentes: AgentesApi,
    @Inject(TESTE_REPOSITORIO) private readonly repositorio: TesteRepositorio,
    @Inject(ARMAZEM_MENSAGENS) private readonly armazem: ArmazemMensagens,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string): Promise<EstadoTeste> {
    exigirEmpresaFechada(ctx0);
    const ctx = ctx0.paraTenant(ctx0.exigirTenant());
    const compilado = await this.agentes.compilarRascunho(ctx, agenteId);
    const pendencias = mapearPendencias(compilado.pendencias);
    const sessao = ctx.usuarioId ? await this.repositorio.sessaoAberta(ctx, agenteId, ctx.usuarioId) : null;
    if (!sessao) {
      return { conversaId: null, hashRascunho: compilado.hash, hashDaSessao: null, desatualizada: false, testeValido: false, mensagens: [], pendencias, agoraSimulado: null, contatoTeste: { ...CONTATO_DE_TESTE } };
    }
    return {
      conversaId: sessao.id,
      hashRascunho: compilado.hash,
      hashDaSessao: sessao.hashDoSnapshot,
      desatualizada: sessao.hashDoSnapshot !== compilado.hash,
      // Só vale para a identidade de comportamento atual; vem de `agents.teste_hash`, então sobrevive a reinício da API.
      testeValido: await this.agentes.testeValidoPara(ctx, agenteId, compilado.identidade),
      mensagens: await this.armazem.listar(ctx, sessao.id),
      pendencias,
      agoraSimulado: sessao.horarioSimulado,
      contatoTeste: sessao.contato,
    };
  }
}
