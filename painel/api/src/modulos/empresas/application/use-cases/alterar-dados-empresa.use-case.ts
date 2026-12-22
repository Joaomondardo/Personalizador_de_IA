import { Inject, Injectable } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { EmpresaDetalhada } from '../../domain/empresa';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio, type PatchEmpresa } from '../../domain/repositories/empresa-repositorio';
import { PRODUTOS_NA_BASE_REPOSITORIO, type ProdutosNaBaseRepositorio } from '../../domain/repositories/produtos-na-base-repositorio';
import { CAMPOS_DADOS_EMPRESA, validarCamposEditaveis } from '../../domain/services/regras-empresa';

@Injectable()
export class AlterarDadosEmpresaUseCase {
  constructor(
    @Inject(EMPRESA_REPOSITORIO) private readonly repositorio: EmpresaRepositorio,
    private readonly transacao: Transacao,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(PRODUTOS_NA_BASE_REPOSITORIO) private readonly produtosNaBase?: ProdutosNaBaseRepositorio,
  ) {}

  /**
   * Rota de transição: edita o nome interno (só a Upp) e produtos e serviços em `tenants` (até a E3). Setor, diferenciais e público-alvo saíram (DEV-364, EMP-4). P3 (decisão de 13/12/2026): nada aqui regrava rascunhos, versões nem
   * prompts, e o hash de compilação não muda. A edição chega ao agente publicado (e ao chat de teste) porque a cada execução o painel
   * lê o cadastro e manda os dados atuais ao motor (`AgentesApi.dadosEmpresaParaExecucao`), que os coloca no lugar dos marcadores do prompt.
   */
  async executar(ctx: ContextoAcesso, tenantId: string, patch: PatchEmpresa): Promise<EmpresaDetalhada> {
    const campos = CAMPOS_DADOS_EMPRESA.filter((c) => patch[c] !== undefined);
    if (campos.length === 0) {
      throw new ErroValidacao('Informe ao menos um campo para alterar.', [{ campo: '', mensagem: 'Nenhum campo informado.' }]);
    }

    if (!ctx.ehUpp) {
      if (ctx.papel !== 'CLIENTE_GESTOR') throw new ErroProibido('Seu perfil não pode editar os dados da empresa.');
      if (tenantId !== ctx.tenantId) {
        await this.auditoria.registrar(ctx, {
          tipo: 'acesso.negado',
          entidade: 'tenant',
          entidadeId: tenantId,
          resumo: 'Tentativa de alterar os dados de outra empresa.',
        });
        throw new ErroProibido();
      }
      validarCamposEditaveis(campos, false);
    }

    // `tenants` só aceita escrita em escopo global (RLS: o cliente não altera a própria liberação nem o
    // limite). A edição do cliente roda, então, em transação de sistema, SÓ DEPOIS das validações acima:
    // o tenant é o do próprio contexto, o papel é CLIENTE_GESTOR e os campos são os permitidos. A auditoria
    // usa o contexto do usuário (autor real) dentro da mesma transação global.
    const ctxEscrita = ctx.ehUpp ? ctx : ContextoAcesso.sistema(ctx.requestId);
    return this.transacao.executar(ctxEscrita, async (t) => {
      const antes = await this.repositorio.buscarPorId(ctxEscrita, tenantId, t);
      if (!antes) throw new ErroNaoEncontrado('Empresa não encontrada.');
      if (patch.produtos !== undefined && this.produtosNaBase) {
        // A mesma trava das ações da Upp (copiar, cortar...): o texto não muda no meio de uma cópia.
        await this.produtosNaBase.travar(ctxEscrita, tenantId, t);
        const linha = await this.produtosNaBase.obter(ctxEscrita, tenantId, t);
        // Textos aprovados pelo João em 21/12 (docs/especificacoes/dev-363-produtos-na-base.md, seção 7).
        if (linha && linha.estado !== 'DESCARTADO') throw new ErroConflito('Os produtos e serviços agora ficam na base de conhecimento. Edite o card Produtos e serviços.', 'PRODUTOS_NA_BASE');
      }
      const depois = await this.repositorio.atualizar(ctxEscrita, tenantId, patch, t);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'tenant.dados_alterados',
          tenantId,
          entidade: 'tenant',
          entidadeId: tenantId,
          resumo: `Dados de ${depois.nome} alterados: ${campos.join(', ')}.`,
          mudancas: { campos },
        },
        t,
      );
      return depois;
    });
  }
}
