import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { EmpresasApi, type FonteDadosEmpresa } from '../../../empresas/application/api/empresas.api';
import { empresaParaInstrucoes } from '../../domain/services/empresa-nas-instrucoes';
import { impressaoDaEmpresa } from '../../domain/services/identidade-do-teste';
import { type ContatoParaPrompt, type DadosEmpresaDoPrompt, montarDadosEmpresaDoPrompt } from '../../domain/services/prompt-compiler';

/**
 * Dados da empresa do contexto, já formatados para o prompt (P3: publicar a empresa muda o agente na próxima mensagem, sem republicar).
 * DEV-364, EMP-4: `publicado` (atendimento real) lê a versão publicada dos dados da empresa e, antes da 1ª publicação, usa só o nome
 * interno da conta e os produtos; `rascunho` (chat de teste) lê o rascunho. Os produtos vêm de `tenants` nos dois casos (até a E3).
 * Lê a cada chamada: nada fica em cache. O resultado NUNCA vai a log. `contato` (opcional) acrescenta a subseção `### Contato atual`
 * com o nome e o telefone completo (decisão de 16/12/2026). `agora` (opcional) acrescenta ao horário de funcionamento a linha
 * `Situação agora` (aberta ou fechada); sem ele, o texto não depende do relógio (a impressão do teste fica estável).
 */
@Injectable()
export class DadosEmpresaPromptUseCase {
  constructor(@Inject(EmpresasApi) private readonly empresas: EmpresasApi) {}

  async executar(ctx: ContextoAcesso, fonte: FonteDadosEmpresa, contato?: ContatoParaPrompt | null, t?: TransacaoCtx, agora?: Date): Promise<DadosEmpresaDoPrompt> {
    const origem = await this.empresas.dadosParaInstrucoes(ctx, ctx.exigirTenant(), fonte, t);
    return montarDadosEmpresaDoPrompt(empresaParaInstrucoes(origem), contato, agora);
  }

  /** EMP-4: impressão do rascunho da empresa como entra nas instruções do chat de teste, sem o contato (indicador de "testada"). */
  async impressaoDoRascunho(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<string> {
    return impressaoDaEmpresa(await this.executar(ctx, 'rascunho', null, t));
  }
}
