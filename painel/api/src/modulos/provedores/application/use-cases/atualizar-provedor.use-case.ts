import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ehPapelGestor } from '../../../../compartilhado/domain/papeis';
import { ErroConflito, ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { CifraCredenciais, ultimosQuatro } from '../../../../compartilhado/infrastructure/cifra';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { ProvedorAdmin } from '../../domain/provedor';
import type { TabelaFaixas } from '../../domain/services/faixas';
import { type ModeloEntrada, montarModelos, paraProvedorAdmin } from '../../domain/services/visoes-provedor';
import { exigirTabelaValida } from './criar-provedor.use-case';
import { RegistroConsultaUsoProvedor } from '../ports/consulta-uso-provedor.port';
import {
  type AlteracaoProvedor,
  PROVEDORES_REPOSITORIO,
  type ProvedoresRepositorio,
} from '../ports/provedores-repositorio.port';

export interface AtualizarProvedorEntrada {
  nome?: string;
  credencial?: string;
  ativo?: boolean;
  modelos?: ModeloEntrada[];
  /** `null` apaga a tabela de faixas. Ausente = não altera. */
  faixas?: TabelaFaixas | null;
  urlPrecos?: string;
}

@Injectable()
export class AtualizarProvedorUseCase {
  constructor(
    @Inject(PROVEDORES_REPOSITORIO) private readonly repositorio: ProvedoresRepositorio,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly transacao: Transacao,
    private readonly cifra: CifraCredenciais,
    private readonly consultaUso: RegistroConsultaUsoProvedor,
  ) {}

  executar(ctx: ContextoAcesso, id: string, entrada: AtualizarProvedorEntrada): Promise<ProvedorAdmin> {
    // SEC-3: o catálogo global é de MASTER concedido; a checagem não depende só do guard da rota.
    if (ctx.escopo === 'global' && ctx.papel !== 'MASTER') throw new ErroProibido();
    // Em escopo de tenant só a conta cliente gestora escreve; `UPP_SEM_ACESSO` também tem escopo de tenant e não passa.
    if (ctx.escopo === 'tenant' && !ehPapelGestor(ctx.papel)) throw new ErroProibido();
    return this.transacao.executar(ctx, async (t) => {
      const atual = await this.repositorio.obter(ctx, id, t);
      if (!atual) throw new ErroNaoEncontrado('Provedor não encontrado.', 'PROVEDOR_NAO_ENCONTRADO');
      // A conta cliente só altera o que é da própria empresa; o provedor da Upp é leitura.
      if (ctx.escopo === 'tenant' && atual.tenantId !== ctx.tenantId) {
        throw new ErroProibido('Este provedor é da Upp e não pode ser alterado pela empresa.', 'PROVEDOR_DA_UPP');
      }
      if (entrada.ativo === false && atual.ativo && (await this.consultaUso.obter().emUso(ctx, id))) {
        throw new ErroConflito('Este provedor está em uso por agentes. Desvincule os agentes antes de desativar.', 'PROVEDOR_EM_USO');
      }
      // A tela do provedor reenvia a lista de modelos junto com as faixas: só conta como alteração se a lista mudou de fato.
      const modelosMudaram = entrada.modelos !== undefined && JSON.stringify(montarModelos(entrada.modelos)) !== JSON.stringify(atual.modelos);
      if (atual.tipo === 'demonstracao' && (entrada.credencial !== undefined || modelosMudaram)) {
        throw new ErroConflito('O provedor de demonstração não aceita chave nem lista de modelos.', 'PROVEDOR_DEMONSTRACAO');
      }

      // As faixas apontam para modelos do provedor: ao trocar a lista de modelos ou a tabela, a tabela que valer tem de continuar fechando.
      const modelosDepois = entrada.modelos !== undefined ? montarModelos(entrada.modelos) : atual.modelos;
      const faixasDepois = entrada.faixas !== undefined ? entrada.faixas : atual.faixas;
      if ((entrada.faixas !== undefined || entrada.modelos !== undefined) && faixasDepois) exigirTabelaValida(faixasDepois, modelosDepois);

      const alteracao: AlteracaoProvedor = {};
      const campos: string[] = [];
      if (entrada.nome !== undefined && entrada.nome !== atual.nome) {
        alteracao.nome = entrada.nome;
        campos.push('nome');
      }
      if (entrada.ativo !== undefined && entrada.ativo !== atual.ativo) {
        alteracao.ativo = entrada.ativo;
        campos.push('ativo');
      }
      if (entrada.urlPrecos !== undefined && entrada.urlPrecos !== atual.urlPrecos) {
        alteracao.urlPrecos = entrada.urlPrecos;
        campos.push('urlPrecos');
      }
      if (entrada.modelos !== undefined) {
        const modelos = montarModelos(entrada.modelos);
        if (JSON.stringify(modelos) !== JSON.stringify(atual.modelos)) {
          alteracao.modelos = modelos;
          campos.push('modelos');
        }
      }
      if (entrada.faixas !== undefined && JSON.stringify(entrada.faixas) !== JSON.stringify(atual.faixas)) {
        alteracao.faixas = entrada.faixas;
        campos.push('faixas');
      }
      const credencialAlterada = entrada.credencial !== undefined;
      if (entrada.credencial !== undefined) {
        alteracao.credencialCifrada = this.cifra.cifrar(entrada.credencial);
        alteracao.credencialFinal = ultimosQuatro(entrada.credencial);
        campos.push('credencial');
      }

      const depois = campos.length ? await this.repositorio.atualizar(ctx, id, alteracao, t) : atual;
      if (!depois) throw new ErroNaoEncontrado('Provedor não encontrado.', 'PROVEDOR_NAO_ENCONTRADO');
      if (campos.length) {
        await this.auditoria.registrar(
          ctx,
          {
            tipo: 'provedor.atualizado',
            entidade: 'provider',
            entidadeId: id,
            resumo: `Provedor "${depois.nome}" atualizado (${campos.join(', ')}).`,
            // `credencialAlterada` é booleano: o valor da chave nunca entra na auditoria.
            mudancas: { campos, credencialAlterada, ...(entrada.ativo !== undefined ? { ativo: depois.ativo } : {}) },
            tenantId: ctx.escopo === 'tenant' ? ctx.tenantId : null,
          },
          t,
        );
      }
      return paraProvedorAdmin(depois);
    });
  }
}
