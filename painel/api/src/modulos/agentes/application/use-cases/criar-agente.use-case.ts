import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { PerfisApi } from '../../../perfis/application/api/perfis.api';
import { clonarJson, normalizarRascunho } from '../../domain/config-padrao';
import { hashRascunho } from '../../domain/hash';
import { escopoDaEmpresa, exigirEscrita } from '../permissoes';
import { ControleVagas } from '../services/controle-vagas';
import { ServicoAgente } from '../services/servico-agente';
import type { DetalheAgente } from './dto';
import { ObterAgenteUseCase } from './obter-agente.use-case';

export const LIMITE_NOME_PADRAO = 120;

export function validarNomeAgente(nome: string, limite: number): string {
  const limpo = nome.trim();
  if (!limpo) throw new ErroValidacao('Dê um nome ao agente.', [{ campo: 'nome', mensagem: 'Campo obrigatório.' }]);
  if (limpo.length > limite) throw new ErroValidacao('O nome do agente é longo demais.', [{ campo: 'nome', mensagem: `Use no máximo ${limite} caracteres.` }]);
  return limpo;
}

/** `POST /agents`: nasce em RASCUNHO com os padrões do perfil, ocupa vaga e não atende ninguém até a primeira publicação. */
@Injectable()
export class CriarAgenteUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly transacao: Transacao,
    private readonly vagas: ControleVagas,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly obter: ObterAgenteUseCase,
  ) {}

  async executar(ctx0: ContextoAcesso, entrada: { perfilId: string; nome: string }): Promise<DetalheAgente> {
    exigirEscrita(ctx0);
    const ctx = escopoDaEmpresa(ctx0);
    const repo = this.servico.repositorio;
    const autor = this.servico.autor(ctx);

    const agenteId = await this.transacao.executar(ctx, async (t) => {
      await this.vagas.reservar(ctx, t);
      const perfil = await this.perfis.obterPerfil(ctx, entrada.perfilId, t);
      if (!perfil) throw new ErroNaoEncontrado('Este perfil não está disponível para a sua empresa.', 'PERFIL_NAO_ENCONTRADO');
      const nome = validarNomeAgente(entrada.nome, perfil.limites['identidade.nome'] ?? LIMITE_NOME_PADRAO);

      const config = normalizarRascunho(clonarJson(perfil.padroes));
      config.identidade.nome = nome;
      const agente = await repo.criar(
        ctx,
        { profileId: perfil.id, nome, rascunho: config, rascunhoHash: hashRascunho(config, []), criadoPorId: autor.autorId },
        t,
      );
      await this.servico.registrarRevisao(ctx, agente.id, config, [], 'CRIACAO', t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'agente.criado', entidade: 'agent', entidadeId: agente.id, resumo: `Agente criado: ${nome}`, mudancas: { perfilId: perfil.id, perfil: perfil.nome } },
        t,
      );
      return agente.id;
    });
    return this.obter.executar(ctx, agenteId);
  }
}
