import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoAutenticado } from '../../../../compartilhado/domain/erros';
import type { Papel } from '../../../../compartilhado/domain/papeis';
import type { PessoaSessao, TipoConta } from '../../../../compartilhado/http/sessao.service';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';

export interface DadosDaSessao {
  conta: { id: string; nome: string; tipo: TipoConta };
  pessoa: PessoaSessao | null;
  papel: Papel;
  /** Entrada com assinatura verificada. Sem ela, `pessoa.id` não é devolvido (a web só mostra o identificador de sessão assinada). */
  assinada: boolean;
}

function omitirId(pessoa: PessoaSessao): PessoaSessao | null {
  return pessoa.nome ? { nome: pessoa.nome } : null;
}

@Injectable()
export class ObterSessaoUseCase {
  constructor(@Inject(EmpresasApi) private readonly empresas: EmpresasApi) {}

  /** `pessoa` vem do cookie (já validado); o nome da conta e o tipo vêm do banco. */
  async executar(ctx: ContextoAcesso, pessoa: PessoaSessao | null, assinada = false): Promise<DadosDaSessao> {
    const conta = await this.empresas.obterTenant(ctx, ctx.exigirTenant());
    if (!conta) throw new ErroNaoAutenticado();
    return {
      conta: { id: conta.id, nome: conta.nome, tipo: conta.master ? 'UPP' : 'CLIENTE' },
      pessoa: assinada || !pessoa ? pessoa : omitirId(pessoa),
      papel: ctx.papel as Papel,
      assinada,
    };
  }
}
