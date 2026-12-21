import { Inject, Injectable, Logger } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoAutenticado } from '../../../../compartilhado/domain/erros';
import type { Papel } from '../../../../compartilhado/domain/papeis';
import { JanelaDeAvisos } from '../../../../compartilhado/domain/janela-avisos';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AMBIENTE, type Ambiente, aceitaPessoasFicticias } from '../../../../compartilhado/infrastructure/ambiente';
import type { PessoaSessao, TipoConta } from '../../../../compartilhado/http/sessao.service';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import {
  ADMINISTRADORES_UPP_REPOSITORIO,
  type AdministradoresUppRepositorio,
} from '../../domain/repositories/administradores-upp-repositorio';
import { ENTRADA_REPOSITORIO, type EntradaRepositorio } from '../../domain/repositories/entrada-repositorio';
import { papelDaSessao } from '../../domain/services/papel-da-sessao';
import {
  assinaturaConfere,
  atorDaEntrada,
  type CamposEntrada,
  expiracaoValida,
  hashDoNonce,
  higienizarNome,
  nonceValido,
  rotuloDoAtor,
  sigComFormatoValido,
  temCaractereProibido,
} from '../../domain/services/link-entrada';
import { companyDaEntrada, type EntrarDto, entrarSchema } from '../../domain/entrada-schema';

export const MENSAGEM_ACESSO_INDISPONIVEL = 'Não foi possível abrir o acesso. Peça um novo link ao Uppchannel.';
export const CODIGO_ACESSO_INDISPONIVEL = 'ACESSO_INDISPONIVEL';
const JANELA_RECUSA_MS = 10 * 60_000;

export type MotivoRecusa = 'assinatura_invalida' | 'expirado' | 'nonce_reutilizado' | 'conta_invalida' | 'sem_assinatura' | 'pessoa_obrigatoria' | 'sessao_revogada';


export interface ResultadoEntrada {
  sessao: { tenantId: string; tipo: TipoConta; ator: string; nome: string; pessoa: PessoaSessao | null; assinada: boolean };
  conta: { id: string; nome: string; tipo: TipoConta };
  pessoa: PessoaSessao | null;
}

/** Recusa única: mesmo status, código e mensagem para qualquer motivo (nada separa "conta inexistente" de "assinatura errada"). */
function recusa(): ErroNaoAutenticado {
  return new ErroNaoAutenticado(MENSAGEM_ACESSO_INDISPONIVEL, CODIGO_ACESSO_INDISPONIVEL);
}

/**
 * Entrada por link assinado do Uppchannel (docs/arquitetura-visao-cliente.md, seção 4).
 * Ordem: formato -> conta lida (somente leitura) -> HMAC em tempo constante -> exp -> conta ativa/liberada -> nonce.
 * Nada é gravado antes de a assinatura ser conferida.
 *
 * A conta Upp só aceita o segredo de administrador (`SEGREDO_ENTRADA_ADMIN`); a conta cliente, só o do Uppchannel.
 *
 * Entrada SEM assinatura (respostas, item 98): só com `ENTRADA_SEM_ASSINATURA=true` e só para conta cliente; o modo demonstração não a liga.
 * A conta Upp é sempre recusada sem assinatura. Vale só para o link que traz apenas a conta (e, se vierem, a pessoa): um link com `sig`, `exp`
 * ou `nonce` segue o caminho assinado inteiro, e assinatura errada continua recusada. A sessão nasce com `assinada: false`, sem `pessoa.id`, e o
 * ator é a própria conta (a pessoa informada não foi verificada); cada entrada fica na auditoria marcada como sem assinatura.
 */
@Injectable()
export class EntrarUseCase {
  private readonly avisos = new JanelaDeAvisos(JANELA_RECUSA_MS);
  private readonly log = new Logger(EntrarUseCase.name);

  constructor(
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(ENTRADA_REPOSITORIO) private readonly entradas: EntradaRepositorio,
    @Inject(ADMINISTRADORES_UPP_REPOSITORIO) private readonly livro: AdministradoresUppRepositorio,
    private readonly transacao: Transacao,
  ) {}

  /** `ctx` é o contexto de sistema (rota pública). */
  async executar(ctx: ContextoAcesso, corpo: unknown): Promise<ResultadoEntrada> {
    const lido = entrarSchema.safeParse(corpo);
    const company = lido.success ? companyDaEntrada(lido.data.company) : null;
    if (!lido.success || !company) throw await this.recusar(ctx, 'assinatura_invalida', company);
    const d = lido.data;

    const conta = await this.empresas.obterTenant(ctx, company);
    if (d.sig === undefined) {
      // A conta Upp nunca entra sem assinatura. Para as demais, só com a variável ligada e com o link que traz só a conta (e a pessoa).
      if (!this.ambiente.ENTRADA_SEM_ASSINATURA || conta?.master || d.exp !== undefined || d.nonce !== undefined) throw await this.recusar(ctx, 'sem_assinatura', company);
      return this.entrarSemAssinatura(ctx, conta, company, d);
    }
    if (d.exp === undefined || d.nonce === undefined) throw await this.recusar(ctx, 'assinatura_invalida', company);
    const campos: CamposEntrada = {
      company,
      exp: String(d.exp),
      nonce: d.nonce,
      ...(d.pessoaId === undefined ? {} : { pessoaId: d.pessoaId }),
      ...(d.pessoaNome === undefined ? {} : { pessoaNome: d.pessoaNome }),
    };
    if (temCaractereProibido(campos) || !nonceValido(campos.nonce) || !sigComFormatoValido(d.sig)) {
      throw await this.recusar(ctx, 'assinatura_invalida', company);
    }
    // SEC-4: cada tipo de conta aceita só o seu segredo. A conta Upp: o de administrador (interno); as demais: o do Uppchannel.
    const segredos = conta?.master
      ? [this.ambiente.SEGREDO_ENTRADA_ADMIN, ...(this.ambiente.SEGREDO_ENTRADA_ADMIN_ANTERIOR ? [this.ambiente.SEGREDO_ENTRADA_ADMIN_ANTERIOR] : [])]
      : [this.ambiente.UPPCHANNEL_SEGREDO_ENTRADA, ...(this.ambiente.UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR ? [this.ambiente.UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR] : [])];
    if (!assinaturaConfere(segredos, campos, d.sig)) throw await this.recusar(ctx, 'assinatura_invalida', company);
    // SEC-13: a sessão só é marcada como assinada depois deste ponto, em que a verificação passou.
    const assinada = true;
    const exp = Number(campos.exp);
    if (!expiracaoValida(exp, Date.now())) throw await this.recusar(ctx, 'expirado', company);
    const nonceParaGravar = { hash: hashDoNonce(campos.nonce), expiraEm: new Date((exp + 60) * 1000) };
    const nomeInformado = higienizarNome(d.pessoaNome);
    const pessoa: PessoaSessao | null =
      d.pessoaId !== undefined || nomeInformado ? { ...(d.pessoaId === undefined ? {} : { id: d.pessoaId }), ...(nomeInformado ? { nome: nomeInformado } : {}) } : null;

    // A conta master nunca é desabilitada; as demais precisam estar ativas e com acesso liberado.
    if (!conta || !conta.ativo || (!conta.master && !conta.acessoHabilitado)) throw await this.recusar(ctx, 'conta_invalida', company);

    // A conta master só entra por link que identifica a pessoa (rastro da auditoria e papel lido do livro).
    if (conta.master && !pessoa?.id) throw await this.recusar(ctx, 'pessoa_obrigatoria', conta.id);

    const tipo: TipoConta = conta.master ? 'UPP' : 'CLIENTE';
    // Conta Upp: o papel vem do livro de administradores (503 se ele não puder ser lido). Pessoa sem concessão vigente entra sem acesso administrativo.
    // O papel é decidido ANTES de consumir o nonce: um 503 ou uma revogação recente não queimam o link.
    const pessoaDoCookie: PessoaSessao | null = pessoa;
    let papel: Papel = 'CLIENTE_GESTOR';
    let rotuloDoLivro: string | null = null;
    if (conta.master && pessoa?.id) {
      const concessao = await this.livro.estadoDaPessoa(ctx, pessoa.id);
      const decidido = papelDaSessao({ contaMaster: true, assinada: true, pessoaId: pessoa.id, concessao, emitidaEmMs: Date.now(), aceitaFicticios: aceitaPessoasFicticias(this.ambiente) });
      if (decidido === null) throw await this.recusar(ctx, 'sessao_revogada', conta.id);
      papel = decidido as Papel;
      rotuloDoLivro = concessao.rotulo;
    }

    const novo = await this.entradas.registrarNonce(ctx, { tenantId: conta.id, nonceHash: nonceParaGravar.hash, expiraEm: nonceParaGravar.expiraEm });
    if (!novo) throw await this.recusar(ctx, 'nonce_reutilizado', conta.id);

    const ator = atorDaEntrada(conta.id, pessoaDoCookie?.id);
    const nome = rotuloDoAtor(conta.nome, pessoaDoCookie?.nome ?? '');
    const ctxConta = ContextoAcesso.deUsuario({ usuarioId: ator, usuarioNome: (papel === 'MASTER' || papel === 'UPP') && rotuloDoLivro ? rotuloDoLivro : nome, tenantId: conta.id, papel, requestId: ctx.requestId });
    // O nonce já foi consumido: uma falha de auditoria não pode derrubar a entrada nem exigir novo link. Fica o log (sem dados).
    try {
      await this.transacao.executar(ctxConta, async (t) => {
        await this.auditoria.registrar(
          ctxConta,
          {
            tipo: 'acesso.entrada',
            tenantId: conta.id,
            entidade: 'tenant',
            entidadeId: conta.id,
            resumo: `Entrada pela conta ${conta.nome}.`,
            ...(conta.master ? { mudancas: { assinada: true, ...(pessoa?.id ? { pessoaId: pessoa.id } : {}), origemAssinatura: 'servidor' } } : {}),
          },
          t,
        );
      });
    } catch {
      this.log.error('Falha ao auditar a entrada; a sessão foi aberta mesmo assim.');
    }
    return { sessao: { tenantId: conta.id, tipo, ator, nome, pessoa: pessoaDoCookie, assinada }, conta: { id: conta.id, nome: conta.nome, tipo }, pessoa: pessoaDoCookie };
  }

  /**
   * Entrada de conta cliente sem assinatura (`ENTRADA_SEM_ASSINATURA=true`). Não há nonce (nada a consumir) nem leitura do livro.
   * A pessoa informada no link não foi verificada: o `pessoaId` é descartado, o nome fica só para exibição e o ator das gravações é a conta.
   */
  private async entrarSemAssinatura(ctx: ContextoAcesso, conta: Awaited<ReturnType<EmpresasApi['obterTenant']>>, company: string, d: EntrarDto): Promise<ResultadoEntrada> {
    if (!conta || conta.master || !conta.ativo || !conta.acessoHabilitado) throw await this.recusar(ctx, 'conta_invalida', company);
    const nomeInformado = higienizarNome(d.pessoaNome);
    const pessoa: PessoaSessao | null = nomeInformado ? { nome: nomeInformado } : null;
    const ator = atorDaEntrada(conta.id);
    const nome = rotuloDoAtor(conta.nome, pessoa?.nome ?? '');
    const ctxConta = ContextoAcesso.deUsuario({ usuarioId: ator, usuarioNome: nome, tenantId: conta.id, papel: 'CLIENTE_GESTOR', requestId: ctx.requestId });
    // Mitigação do risco aceito: TODA entrada sem assinatura fica na auditoria da conta, com a marca. Ao contrário da entrada assinada (que já
    // consumiu o nonce), aqui a falha de auditoria IMPEDE a entrada: sem o registro não há sessão, e a pessoa pode tentar de novo.
    await this.transacao.executar(ctxConta, async (t) => {
      await this.auditoria.registrar(
        ctxConta,
        { tipo: 'acesso.entrada', tenantId: conta.id, entidade: 'tenant', entidadeId: conta.id, resumo: `Entrada sem assinatura pela conta ${conta.nome}.`, mudancas: { assinada: false } },
        t,
      );
    });
    return { sessao: { tenantId: conta.id, tipo: 'CLIENTE', ator, nome, pessoa, assinada: false }, conta: { id: conta.id, nome: conta.nome, tipo: 'CLIENTE' }, pessoa };
  }

  /** Auditoria de recusa com amostragem (uma por conta e motivo a cada 10 min), só para conta que existe. */
  private async recusar(ctx: ContextoAcesso, motivo: MotivoRecusa, company: string | null): Promise<ErroNaoAutenticado> {
    try {
      if (company && this.avisos.permitir(`${company}|${motivo}`)) {
        const conta = await this.empresas.obterTenant(ctx, company);
        if (conta) {
          await this.auditoria.registrar(ctx, {
            tipo: 'acesso.entrada_recusada',
            tenantId: conta.id,
            entidade: 'tenant',
            entidadeId: conta.id,
            resumo: 'Entrada recusada.',
            mudancas: { motivo },
          });
        }
      }
    } catch {
      /* a recusa não pode virar erro 500 por falha de auditoria */
    }
    return recusa();
  }
}
