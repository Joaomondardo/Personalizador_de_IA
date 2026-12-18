import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { EmpresaDetalhada } from '../../domain/empresa';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio, type NovaEmpresa } from '../../domain/repositories/empresa-repositorio';
import { companyCanonico, gerarSlug } from '../../domain/value-objects/company';

const TENTATIVAS_SLUG = 5;

@Injectable()
export class CriarEmpresaUseCase {
  constructor(
    @Inject(EMPRESA_REPOSITORIO) private readonly repositorio: EmpresaRepositorio,
    private readonly transacao: Transacao,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  /**
   * `company` (uuid da conta no Uppchannel, informado pela Upp) vira o id do tenant; colisão = COMPANY_EM_USO.
   * Nasce com acesso desabilitado e limite 0: só o master libera e define o limite. O servidor gera o slug (rótulo
   * interno); em colisão (rara) tenta de novo com outro sufixo, cada tentativa em sua própria transação porque uma
   * violação de unicidade aborta a transação do Postgres.
   */
  async executar(ctx: ContextoAcesso, entrada: Omit<NovaEmpresa, 'slug' | 'id'> & { company: string }): Promise<EmpresaDetalhada> {
    const { company, ...dados } = entrada;
    const id = companyCanonico(company);
    if (!id) throw new ErroValidacao('Confira os campos destacados.', [{ campo: 'company', mensagem: 'Informe o uuid da conta da empresa no Uppchannel.' }]);
    if (ctx.papel !== 'MASTER') throw new ErroProibido('Só o master cria empresas.');
    for (let tentativa = 1; ; tentativa += 1) {
      const slug = gerarSlug(dados.nome, randomBytes(2).toString('hex'));
      try {
        return await this.criarComSlug(ctx, { ...dados, id, slug });
      } catch (erro) {
        const colisao = erro instanceof ErroConflito && erro.codigo === 'SLUG_EM_USO';
        if (!colisao || tentativa >= TENTATIVAS_SLUG) throw erro;
      }
    }
  }

  private criarComSlug(ctx: ContextoAcesso, dados: NovaEmpresa): Promise<EmpresaDetalhada> {
    return this.transacao.executar(ctx, async (t) => {
      const empresa = await this.repositorio.criar(ctx, dados, t);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'tenant.criado',
          tenantId: empresa.id,
          entidade: 'tenant',
          entidadeId: empresa.id,
          resumo: `Empresa ${empresa.nome} criada (acesso desabilitado, limite 0).`,
          mudancas: { nome: empresa.nome },
        },
        t,
      );
      return empresa;
    });
  }
}
