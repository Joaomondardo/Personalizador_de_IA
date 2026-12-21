import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { clonarJson } from '../../domain/config-padrao';
import { hashRascunho } from '../../domain/hash';
import { escopoDaEmpresa, exigirEscrita } from '../permissoes';
import { ControleAcesso } from '../services/controle-acesso';
import { ServicoAgente } from '../services/servico-agente';
import type { DetalheAgente } from './dto';
import { LIMITE_NOME_PADRAO, validarNomeAgente } from './criar-agente.use-case';
import { ObterAgenteUseCase } from './obter-agente.use-case';

/** `POST /agents/:id/duplicate`: rascunho novo com a mesma configuração e as mesmas bases; sem canal e sem versões. É assim que a empresa tem dois agentes do mesmo modelo. */
@Injectable()
export class DuplicarAgenteUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly transacao: Transacao,
    private readonly acesso: ControleAcesso,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly obter: ObterAgenteUseCase,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, entrada: { nome?: string }): Promise<DetalheAgente> {
    exigirEscrita(ctx0);
    const ctx = escopoDaEmpresa(ctx0);
    const repo = this.servico.repositorio;
    const autor = this.servico.autor(ctx);

    const novoId = await this.transacao.executar(ctx, async (t) => {
      await this.acesso.exigir(ctx, t);
      const origem = await this.servico.exigirAgente(ctx, agenteId, {}, t);
      this.servico.exigirNaoArquivado(origem);
      const perfil = await this.servico.exigirPerfil(ctx, origem, t);
      const limite = perfil.limites['identidade.nome'] ?? LIMITE_NOME_PADRAO;
      const sugerido = `${origem.nome} (cópia)`.slice(0, limite);
      const nome = validarNomeAgente(entrada.nome ?? sugerido, limite);

      const config = clonarJson(origem.rascunho);
      config.identidade.nome = nome;
      const vinculos = await repo.obterVinculos(ctx, origem.id, t);
      const novo = await repo.criar(
        ctx,
        { profileId: origem.profileId, nome, rascunho: config, rascunhoHash: hashRascunho(config, vinculos, perfil.objetivos), criadoPorId: autor.autorId },
        t,
      );
      if (vinculos.length) await repo.substituirVinculos(ctx, novo.id, vinculos, t);
      await this.servico.registrarRevisao(ctx, novo.id, config, vinculos, 'DUPLICACAO', t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'agente.duplicado', entidade: 'agent', entidadeId: novo.id, resumo: `Agente duplicado: ${origem.nome} para ${nome}`, mudancas: { origemId: origem.id } },
        t,
      );
      return novo.id;
    });
    return this.obter.executar(ctx, novoId);
  }
}
