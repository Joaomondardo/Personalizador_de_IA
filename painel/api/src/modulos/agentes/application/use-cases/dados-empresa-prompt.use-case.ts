import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { type ContatoParaPrompt, type DadosEmpresaDoPrompt, montarDadosEmpresaDoPrompt } from '../../domain/services/prompt-compiler';

/**
 * Dados cadastrais ATUAIS da empresa do contexto, já formatados para o prompt (P3: editar a empresa muda o agente na próxima
 * mensagem, sem republicar). O horário de atendimento saiu do cadastro (DEV-364); o nome continua sendo o nome interno da conta, como antes. Ligar o
 * rascunho e a versão publicada da empresa aqui é o EMP-4. Lê a cada chamada: nada fica em cache. O resultado NUNCA vai a log. `contato` (opcional) acrescenta a subseção `### Contato atual` com o nome e o telefone completo (decisão de 16/12/2026).
 */
@Injectable()
export class DadosEmpresaPromptUseCase {
  constructor(@Inject(EmpresasApi) private readonly empresas: EmpresasApi) {}

  async executar(ctx: ContextoAcesso, t?: TransacaoCtx, contato?: ContatoParaPrompt | null): Promise<DadosEmpresaDoPrompt> {
    const e = await this.empresas.obterTenant(ctx, ctx.exigirTenant(), t);
    return montarDadosEmpresaDoPrompt(e ? { nome: e.nomeInterno, setor: e.setor, produtos: e.produtos, diferenciais: e.diferenciais, publicoAlvo: e.publicoAlvo } : null, contato);
  }
}
