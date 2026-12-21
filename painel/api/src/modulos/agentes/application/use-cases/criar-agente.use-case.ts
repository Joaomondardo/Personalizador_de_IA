import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { HabilidadesApi } from '../../../habilidades/application/api/habilidades.api';
import { PerfisApi } from '../../../perfis/application/api/perfis.api';
import { clonarJson, normalizarConfig } from '../../domain/config-padrao';
import { hashRascunho } from '../../domain/hash';
import { ligarHabilidadesDoObjetivo } from '../../domain/habilidades-do-objetivo';
import { habilidadesIniciais } from '../../domain/habilidades-iniciais';
import { escopoDaEmpresa, exigirEscrita } from '../permissoes';
import { ControleAcesso } from '../services/controle-acesso';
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

/**
 * `POST /agents`: o cliente escolhe um agente do catálogo (perfil PUBLICADO e liberado à empresa) e o agente nasce em RASCUNHO com os
 * padrões dele, sem atender ninguém até a primeira publicação. Sem limite de agentes (18/12): dois do mesmo modelo, pelo "Duplicar".
 */
@Injectable()
export class CriarAgenteUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly transacao: Transacao,
    private readonly acesso: ControleAcesso,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(HabilidadesApi) private readonly habilidades: HabilidadesApi,
    private readonly obter: ObterAgenteUseCase,
  ) {}

  async executar(ctx0: ContextoAcesso, entrada: { perfilId: string; nome: string }): Promise<DetalheAgente> {
    exigirEscrita(ctx0);
    const ctx = escopoDaEmpresa(ctx0);
    const repo = this.servico.repositorio;
    const autor = this.servico.autor(ctx);

    const agenteId = await this.transacao.executar(ctx, async (t) => {
      await this.acesso.exigir(ctx, t);
      const perfil = await this.perfis.obterModeloDoCatalogo(ctx, entrada.perfilId, t);
      if (!perfil) throw new ErroNaoEncontrado('Este agente não está disponível no catálogo da sua empresa.', 'PERFIL_NAO_ENCONTRADO');
      const nome = validarNomeAgente(entrada.nome, perfil.limites['identidade.nome'] ?? LIMITE_NOME_PADRAO);

      const config = normalizarConfig(clonarJson(perfil.padroes));
      // Passo 1 da esteira (G4; João, 21/12): o nome dado na criação é o nome do agente (`identidade.nome`, o que o cliente vê no WhatsApp)
      // e o nome da lista, digitado uma vez só. Substitui o "nasce vazio" do QA de 19/12.
      config.identidade.nome = nome;
      // Habilidades que funcionam sem configuração já vêm ligadas (retorno do Luciano de 19/12).
      const funcionais = new Set((await this.habilidades.listar(ctx, { apenasFuncionais: true })).map((h) => h.chave));
      config.habilidades.ativas = habilidadesIniciais(config.habilidades.ativas, perfil.habilidades, funcionais);
      // "Quem é o agente" (DEV-364): agente do catálogo com um objetivo só nasce com ele escolhido.
      if (perfil.objetivos.length === 1) config.objetivo.id = perfil.objetivos[0]!.id;
      // O objetivo com que o agente nasce (o único do modelo ou o padrão do perfil) já liga a ação que ele pede (esteira, seção 3.1).
      config.habilidades.ativas = ligarHabilidadesDoObjetivo(config.objetivo.id, config.habilidades.ativas, perfil.habilidades, funcionais);
      const agente = await repo.criar(
        ctx,
        { profileId: perfil.id, nome, rascunho: config, rascunhoHash: hashRascunho(config, [], perfil.objetivos), criadoPorId: autor.autorId },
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
