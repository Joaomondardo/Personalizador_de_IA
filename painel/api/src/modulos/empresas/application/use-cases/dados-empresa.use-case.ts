import { Inject, Injectable } from '@nestjs/common';
import { nomeParaOCliente } from '../../../../compartilhado/domain/autoria';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao, ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { Transacao, type TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { canaisIguais, type EntradaCanais } from '../../../../compartilhado/domain/canais-empresa';
import { horariosIguais, type HorarioEmpresa } from '../../../../compartilhado/domain/horario-empresa';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { CAMPOS_DADOS_EMPRESA_V2, DADOS_EMPRESA_VAZIOS, type DadosEmpresa, type RascunhoEmpresa, type VersaoEmpresa } from '../../domain/dados-empresa';
import { DADOS_EMPRESA_REPOSITORIO, type DadosEmpresaRepositorio } from '../../domain/repositories/dados-empresa-repositorio';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio } from '../../domain/repositories/empresa-repositorio';
import { compararDadosEmpresa, type MudancasDaEtapaEmpresa } from '../../domain/services/comparar-dados-empresa';
import { prepararPatchRascunho, validarPublicacaoEmpresa } from '../../domain/services/rascunho-empresa';

/** Mesmo limite da nota de publicação dos agentes. */
export const NOTA_MAXIMA_EMPRESA = 280;

export interface VisaoDadosEmpresa {
  rascunho: { dados: DadosEmpresa; revisao: number; atualizadoEm: Date; atualizadoPorNome: string | null };
  /** Última versão publicada; `null` antes da 1ª publicação. */
  publicada: { numero: number; dados: DadosEmpresa; nota: string; autorNome: string; criadoEm: Date } | null;
  /** O rascunho difere do que está publicado (ou nada foi publicado ainda). */
  temAlteracoes: boolean;
}

/** Uma versão com o conteúdo (HIS-3, DEV-366). */
export interface DetalheVersaoEmpresa extends Omit<ResumoVersaoEmpresa, 'mudou'> {
  dados: DadosEmpresa;
}

/** Comparação de duas versões (HIS-3): o mesmo formato da comparação de versões do agente (HIS-1, C10). */
export interface ComparacaoVersoesEmpresa {
  a: number;
  b: number;
  /** Quem publicou cada versão e quando (decisão 8). */
  versaoA: { numero: number; autorNome: string; criadoEm: Date };
  versaoB: { numero: number; autorNome: string; criadoEm: Date };
  etapas: MudancasDaEtapaEmpresa[];
}

export interface ResumoVersaoEmpresa {
  numero: number;
  nota: string;
  autorNome: string;
  criadoEm: Date;
  /** A versão que vale hoje (a mais nova). */
  vigente: boolean;
  /** Campos (`empresa.*`) que mudaram desde a versão anterior, sem os valores. `null` na primeira versão. */
  mudou: string[] | null;
}

/**
 * Dados da empresa com rascunho, publicação, versões, restauração e descarte (DEV-364, EMP-3).
 * Quem pode: CLIENTE_GESTOR (na própria empresa) e a Upp (em qualquer empresa) editam, publicam, restauram e descartam; o leitor só lê.
 * Nada aqui muda `tenants` nem as instruções do agente: isso é o EMP-4.
 */
@Injectable()
export class DadosEmpresaUseCase {
  constructor(
    @Inject(EMPRESA_REPOSITORIO) private readonly empresas: EmpresaRepositorio,
    @Inject(DADOS_EMPRESA_REPOSITORIO) private readonly repositorio: DadosEmpresaRepositorio,
    private readonly transacao: Transacao,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async obter(ctx: ContextoAcesso, tenantId: string): Promise<VisaoDadosEmpresa> {
    await this.autorizar(ctx, tenantId, false);
    return this.transacao.executar(ctx, async (t) => {
      const rascunho = await this.rascunho(ctx, tenantId, false, t);
      return this.visao(ctx, tenantId, rascunho, t);
    });
  }

  /** Grava só os campos enviados. `revisaoBase` é a revisão que a tela leu: se outra pessoa gravou depois, recusa e nada se perde. */
  async salvar(
    ctx: ContextoAcesso,
    tenantId: string,
    entrada: { revisaoBase: number; patch: Partial<Record<(typeof CAMPOS_DADOS_EMPRESA_V2)[number], string>> & { horario?: HorarioEmpresa | null; canais?: EntradaCanais | null } },
  ): Promise<VisaoDadosEmpresa> {
    await this.autorizar(ctx, tenantId, true);
    const patch = prepararPatchRascunho(entrada.patch);
    const campos: string[] = CAMPOS_DADOS_EMPRESA_V2.filter((c) => patch[c] !== undefined);
    if (patch.horario !== undefined) campos.push('horario');
    if (patch.canais !== undefined) campos.push('canais');
    if (campos.length === 0) {
      throw new ErroValidacao('Informe ao menos um campo para alterar.', [{ campo: '', mensagem: 'Nenhum campo informado.' }]);
    }
    return this.transacao.executar(ctx, async (t) => {
      const atual = await this.rascunho(ctx, tenantId, true, t);
      this.exigirRevisao(atual, entrada.revisaoBase);
      const mudaram = campos.filter((c) =>
        c === 'horario'
          ? !horariosIguais(patch.horario ?? null, atual.dados.horario)
          : c === 'canais'
            ? !canaisIguais(patch.canais ?? null, atual.dados.canais)
            : patch[c as keyof typeof patch] !== atual.dados[c as keyof DadosEmpresa],
      );
      if (mudaram.length === 0) return this.visao(ctx, tenantId, atual, t);
      const gravado = await this.gravar(ctx, tenantId, { ...atual.dados, ...patch }, atual, t);
      await this.auditoria.registrar(
        ctx,
        // Só os nomes dos campos: o conteúdo (CNPJ inclusive) nunca vai para a auditoria nem para log.
        { tipo: 'tenant.dados_alterados', tenantId, entidade: 'tenant', entidadeId: tenantId, resumo: `Rascunho dos dados da empresa alterado: ${mudaram.join(', ')}.`, mudancas: { campos: mudaram } },
        t,
      );
      return this.visao(ctx, tenantId, gravado, t);
    });
  }

  /** Publica o rascunho como uma versão nova, imutável. Exige nota, razão social, nome fantasia e CNPJ válido. */
  async publicar(ctx: ContextoAcesso, tenantId: string, entrada: { nota: string; revisaoBase?: number }): Promise<VisaoDadosEmpresa> {
    await this.autorizar(ctx, tenantId, true);
    const autor = this.autor(ctx);
    const nota = (entrada.nota ?? '').trim();
    if (!nota) throw new ErroValidacao('Escreva uma nota curta sobre esta publicação.', [{ campo: 'nota', mensagem: 'Campo obrigatório.' }]);
    if (nota.length > NOTA_MAXIMA_EMPRESA) throw new ErroValidacao('A nota passa do limite.', [{ campo: 'nota', mensagem: `Use no máximo ${NOTA_MAXIMA_EMPRESA} caracteres.` }]);
    return this.transacao.executar(ctx, async (t) => {
      const atual = await this.rascunho(ctx, tenantId, true, t);
      if (entrada.revisaoBase !== undefined) this.exigirRevisao(atual, entrada.revisaoBase);
      validarPublicacaoEmpresa(atual.dados);
      const ultima = await this.repositorio.ultimaVersao(ctx, tenantId, t);
      if (ultima && ultima.hash === atual.hash) {
        throw new ErroConflito('Os dados da empresa já estão publicados assim. Não há nada novo para publicar.', 'SEM_ALTERACOES');
      }
      const numero = (ultima?.numero ?? 0) + 1;
      await this.repositorio.criarVersao(ctx, { tenantId, numero, dados: atual.dados, hash: atual.hash, nota, autorId: autor.id, autorNome: autor.nome }, t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'empresa.publicada', tenantId, entidade: 'tenant', entidadeId: tenantId, resumo: `Dados da empresa publicados (versão ${numero}).`, mudancas: { numero } },
        t,
      );
      return this.visao(ctx, tenantId, atual, t);
    });
  }

  /** Todas as versões, da mais nova para a mais antiga, sem paginação. */
  async listarVersoes(ctx: ContextoAcesso, tenantId: string): Promise<ResumoVersaoEmpresa[]> {
    await this.autorizar(ctx, tenantId, false);
    const versoes = await this.repositorio.listarVersoes(ctx, tenantId);
    return versoes.map((v, i) => {
      const anterior = versoes[i + 1];
      return {
        numero: v.numero,
        nota: v.nota,
        autorNome: v.autorNome,
        criadoEm: v.criadoEm,
        vigente: i === 0,
        mudou: anterior ? compararDadosEmpresa(anterior.dados, v.dados).flatMap((e) => e.mudancas.map((m) => m.campo)) : null,
      };
    });
  }

  /** O conteúdo de uma versão publicada (HIS-3). Quem lê os dados da empresa lê as versões dela; só leitura. */
  async obterVersao(ctx: ContextoAcesso, tenantId: string, numero: number): Promise<DetalheVersaoEmpresa> {
    await this.autorizar(ctx, tenantId, false);
    return this.transacao.executar(ctx, async (t) => {
      const versao = await this.repositorio.obterVersao(ctx, tenantId, numero, t);
      if (!versao) throw new ErroNaoEncontrado('Não encontramos esta versão dos dados da empresa.', 'VERSAO_NAO_ENCONTRADA');
      const ultima = await this.repositorio.ultimaVersao(ctx, tenantId, t);
      return { numero: versao.numero, nota: versao.nota, autorNome: versao.autorNome, criadoEm: versao.criadoEm, vigente: ultima?.numero === versao.numero, dados: versao.dados };
    });
  }

  /** Compara duas versões publicadas (HIS-3). Quem lê os dados da empresa compara; só leitura, sem evento. */
  async compararVersoes(ctx: ContextoAcesso, tenantId: string, a: number, b: number): Promise<ComparacaoVersoesEmpresa> {
    const [va, vb] = await Promise.all([this.obterVersao(ctx, tenantId, a), this.obterVersao(ctx, tenantId, b)]);
    const autoria = (v: DetalheVersaoEmpresa) => ({ numero: v.numero, autorNome: v.autorNome, criadoEm: v.criadoEm });
    return { a, b, versaoA: autoria(va), versaoB: autoria(vb), etapas: compararDadosEmpresa(va.dados, vb.dados) };
  }

  /** Copia uma versão para o rascunho. Só o rascunho muda: o que está publicado continua valendo até publicar de novo. */
  async restaurar(ctx: ContextoAcesso, tenantId: string, numero: number, entrada: { confirmar?: boolean; revisaoBase?: number }): Promise<VisaoDadosEmpresa> {
    await this.autorizar(ctx, tenantId, true);
    return this.transacao.executar(ctx, async (t) => {
      const atual = await this.rascunho(ctx, tenantId, true, t);
      const versao = await this.repositorio.obterVersao(ctx, tenantId, numero, t);
      if (!versao) throw new ErroNaoEncontrado('Não encontramos esta versão dos dados da empresa.', 'VERSAO_NAO_ENCONTRADA');
      if (entrada.revisaoBase !== undefined) this.exigirRevisao(atual, entrada.revisaoBase);
      const ultima = await this.repositorio.ultimaVersao(ctx, tenantId, t);
      // Substituir trabalho ainda não publicado exige confirmação, como na restauração dos agentes.
      if (ultima && ultima.hash !== atual.hash && !entrada.confirmar) {
        throw new ErroConflito('O rascunho atual tem alterações que ainda não foram publicadas e será substituído. Confirme para continuar.', 'CONFIRMACAO_NECESSARIA');
      }
      if (versao.hash === atual.hash) return this.visao(ctx, tenantId, atual, t);
      const gravado = await this.gravar(ctx, tenantId, versao.dados, atual, t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'empresa.versao_restaurada', tenantId, entidade: 'tenant', entidadeId: tenantId, resumo: `Versão ${numero} dos dados da empresa restaurada no rascunho.`, mudancas: { numero } },
        t,
      );
      return this.visao(ctx, tenantId, gravado, t);
    });
  }

  /** Joga fora as alterações não publicadas: o rascunho volta a ser igual à última versão publicada. */
  async descartar(ctx: ContextoAcesso, tenantId: string, entrada: { revisaoBase?: number }): Promise<VisaoDadosEmpresa> {
    await this.autorizar(ctx, tenantId, true);
    return this.transacao.executar(ctx, async (t) => {
      const atual = await this.rascunho(ctx, tenantId, true, t);
      if (entrada.revisaoBase !== undefined) this.exigirRevisao(atual, entrada.revisaoBase);
      const ultima = await this.repositorio.ultimaVersao(ctx, tenantId, t);
      if (!ultima) throw new ErroConflito('Ainda não há dados publicados para voltar.', 'SEM_VERSAO_PUBLICADA');
      if (ultima.hash === atual.hash) return this.visao(ctx, tenantId, atual, t);
      const gravado = await this.gravar(ctx, tenantId, ultima.dados, atual, t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'empresa.rascunho_descartado', tenantId, entidade: 'tenant', entidadeId: tenantId, resumo: `Rascunho dos dados da empresa descartado (voltou à versão ${ultima.numero}).`, mudancas: { numero: ultima.numero } },
        t,
      );
      return this.visao(ctx, tenantId, gravado, t);
    });
  }

  // ---- apoio ----

  /** Upp: qualquer empresa; a equipe, só as clientes (a conta da própria Upp é do administrador). Cliente: só a própria; para escrever, só o gestor. */
  private async autorizar(ctx: ContextoAcesso, tenantId: string, escrita: boolean): Promise<void> {
    if (ctx.papel === 'UPP' && tenantId === ctx.tenantId) throw new ErroProibido();
    if (ctx.ehUpp) return;
    if (tenantId !== ctx.tenantId) {
      await this.auditoria.registrar(ctx, { tipo: 'acesso.negado', entidade: 'tenant', entidadeId: tenantId, resumo: 'Tentativa de acessar os dados de outra empresa.' });
      throw new ErroProibido();
    }
    if (escrita && ctx.papel !== 'CLIENTE_GESTOR') throw new ErroProibido('Seu perfil não pode editar os dados da empresa.');
  }

  private autor(ctx: ContextoAcesso): { id: string; nome: string } {
    if (!ctx.usuarioId) throw new ErroProibido('Esta ação exige um usuário autenticado.');
    return { id: ctx.usuarioId, nome: nomeParaOCliente(ctx) };
  }

  /**
   * Rascunho da empresa; com `bloquear`, trava a linha até o fim da transação. Empresa que ainda não tem rascunho (criada antes desta
   * entrega) ganha um vazio na hora: setor, diferenciais e público-alvo não existem mais em `tenants` (DEV-364, EMP-4).
   */
  private async rascunho(ctx: ContextoAcesso, tenantId: string, bloquear: boolean, t: TransacaoCtx): Promise<RascunhoEmpresa> {
    const existente = await this.repositorio.obterRascunho(ctx, tenantId, { bloquear }, t);
    if (existente) return existente;
    const empresa = await this.empresas.buscarPorId(ctx, tenantId, t);
    if (!empresa) throw new ErroNaoEncontrado('Empresa não encontrada.');
    await this.repositorio.criarRascunhoSeFaltar(ctx, tenantId, { ...DADOS_EMPRESA_VAZIOS }, t);
    const criado = await this.repositorio.obterRascunho(ctx, tenantId, { bloquear }, t);
    if (!criado) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return criado;
  }

  private exigirRevisao(atual: RascunhoEmpresa, revisaoBase: number): void {
    if (atual.revisao !== revisaoBase) {
      throw new ErroAplicacao('RASCUNHO_DESATUALIZADO', 'Os dados da empresa foram alterados por outra pessoa. Atualize a tela para ver a versão mais recente.', 409, { revisaoAtual: atual.revisao });
    }
  }

  private async gravar(ctx: ContextoAcesso, tenantId: string, dados: DadosEmpresa, atual: RascunhoEmpresa, t: TransacaoCtx): Promise<RascunhoEmpresa> {
    const gravado = await this.repositorio.gravarRascunho(ctx, tenantId, dados, atual.revisao, { id: ctx.usuarioId, nome: nomeParaOCliente(ctx) }, t);
    // A linha está travada nesta transação: só não grava se a revisão mudou por fora dela.
    if (!gravado) {
      throw new ErroAplicacao('RASCUNHO_DESATUALIZADO', 'Os dados da empresa foram alterados por outra pessoa. Atualize a tela para ver a versão mais recente.', 409);
    }
    return gravado;
  }

  private async visao(ctx: ContextoAcesso, tenantId: string, rascunho: RascunhoEmpresa, t: TransacaoCtx): Promise<VisaoDadosEmpresa> {
    const ultima: VersaoEmpresa | null = await this.repositorio.ultimaVersao(ctx, tenantId, t);
    return {
      rascunho: { dados: rascunho.dados, revisao: rascunho.revisao, atualizadoEm: rascunho.atualizadoEm, atualizadoPorNome: rascunho.atualizadoPorNome },
      publicada: ultima ? { numero: ultima.numero, dados: ultima.dados, nota: ultima.nota, autorNome: ultima.autorNome, criadoEm: ultima.criadoEm } : null,
      temAlteracoes: !ultima || ultima.hash !== rascunho.hash,
    };
  }
}
