import { Injectable } from '@nestjs/common';
import { Prisma, type Equipe } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import { DADOS_EMPRESA_VAZIOS, type DadosEmpresa } from '../../domain/dados-empresa';
import type { EmpresaDetalhada, EquipeEmpresa } from '../../domain/empresa';
import type {
  EmpresaRepositorio,
  NovaEmpresa,
  NovaIntegracao,
  PatchEmpresa,
  SegredosEmpresa,
} from '../../domain/repositories/empresa-repositorio';
import { hashDadosEmpresa, nomeDeExibicao } from '../../domain/services/rascunho-empresa';

/** O nome mostrado depende da última versão publicada dos dados da empresa (DEV-364): vem junto em toda leitura. */
const COM_NOME = {
  empresaVersoes: { orderBy: { numero: 'desc' }, take: 1, select: { dados: true } },
} satisfies Prisma.TenantInclude;
type TenantComNome = Prisma.TenantGetPayload<{ include: typeof COM_NOME }>;

function nomeDaConta(t: TenantComNome): string {
  const publicada = t.empresaVersoes[0]?.dados as Partial<DadosEmpresa> | undefined;
  return nomeDeExibicao(publicada ? { ...DADOS_EMPRESA_VAZIOS, ...publicada } : null, t.nome);
}

function paraEmpresa(t: TenantComNome): EmpresaDetalhada {
  return {
    id: t.id,
    slug: t.company,
    nome: nomeDaConta(t),
    nomeInterno: t.nome,
    master: t.master,
    ativo: t.ativo,
    acessoHabilitado: t.acessoHabilitado,
    limitePaginasVisao: t.limitePaginasVisao,
    produtos: t.produtos,
    integracao: {
      uppchannelConfigurada: t.uppchannelTokenCifrado !== null,
      uppchannelTokenFinal: t.uppchannelTokenFinal,
    },
    sessoesValidasDesde: t.sessoesValidasDesde,
    criadoEm: t.criadoEm,
    atualizadoEm: t.atualizadoEm,
  };
}

function paraEquipe(e: Equipe): EquipeEmpresa {
  return { id: e.id, tenantId: e.tenantId, nome: e.nome, uppchannelId: e.uppchannelId, ativa: e.ativa };
}

function ehViolacaoUnica(erro: unknown): boolean {
  return erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002';
}

@Injectable()
export class EmpresaPrismaRepository implements EmpresaRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async buscarPorId(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<EmpresaDetalhada | null> {
    const linha = await this.prisma.executar(ctx, t, (tx) => tx.tenant.findUnique({ where: { id }, include: COM_NOME }));
    return linha ? paraEmpresa(linha) : null;
  }

  async listar(ctx: ContextoAcesso, busca?: string): Promise<EmpresaDetalhada[]> {
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.tenant.findMany({ orderBy: [{ master: 'desc' }, { criadoEm: 'asc' }], include: COM_NOME }));
    // Filtro feito aqui, e nao no LIKE do banco: "acao" acha "Ação" e "%" e "_" sao letras comuns, nao curingas.
    const dobrar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const termo = busca ? dobrar(busca.trim()) : '';
    const empresas = linhas.map(paraEmpresa).filter((e) => !termo || dobrar(e.nome).includes(termo));
    // Ordem: a conta Upp primeiro, depois pelo nome mostrado (que pode ser o nome fantasia publicado).
    return empresas.sort((a, b) => Number(b.master) - Number(a.master) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  async criar(ctx: ContextoAcesso, dados: NovaEmpresa, t?: TransacaoCtx): Promise<EmpresaDetalhada> {
    try {
      const { slug, setor: _setor, diferenciais: _diferenciais, publicoAlvo: _publicoAlvo, ...dadosTenant } = dados;
      // O rascunho dos dados da empresa nasce junto, com setor, diferenciais e público-alvo da criação (razão social, nome fantasia e CNPJ
      // ficam vazios). Esses três vivem só no rascunho e nas versões (DEV-364, EMP-4).
      const inicial: DadosEmpresa = { ...DADOS_EMPRESA_VAZIOS, setor: dados.setor, diferenciais: dados.diferenciais, publicoAlvo: dados.publicoAlvo };
      // O horário nasce vazio (coluna nula).
      const { horario: _horario, canais: _canais, ...textosIniciais } = inicial;
      const rascunho = { ...textosIniciais, hash: hashDadosEmpresa(inicial) };
      // O id (uuid da conta no Uppchannel) é informado pela Upp: repetido é erro de negócio, não de geração.
      const existente = await this.prisma.executar(ctx, t, (tx) => tx.tenant.findUnique({ where: { id: dados.id }, select: { id: true } }));
      if (existente) throw new ErroConflito('Já existe uma empresa com este uuid de conta.', 'COMPANY_EM_USO');
      // Nasce com acesso desabilitado (padrão do schema): só o master libera.
      const linha = await this.prisma.executar(ctx, t, (tx) => tx.tenant.create({ data: { ...dadosTenant, company: slug, empresaRascunho: { create: rascunho } }, include: COM_NOME }));
      return paraEmpresa(linha);
    } catch (erro) {
      // O driver não informa qual índice colidiu: o id já foi conferido antes, então o que sobra é o rótulo interno.
      if (ehViolacaoUnica(erro)) throw new ErroConflito('Não foi possível gerar um identificador interno único. Tente novamente.', 'SLUG_EM_USO');
      throw erro;
    }
  }

  async atualizar(ctx: ContextoAcesso, id: string, patch: PatchEmpresa, t?: TransacaoCtx): Promise<EmpresaDetalhada> {
    return this.gravar(ctx, id, t, patch);
  }

  async gravarIntegracao(ctx: ContextoAcesso, id: string, dados: NovaIntegracao, t?: TransacaoCtx): Promise<EmpresaDetalhada> {
    return this.gravar(ctx, id, t, dados);
  }

  private async gravar(ctx: ContextoAcesso, id: string, t: TransacaoCtx | undefined, dados: Prisma.TenantUpdateInput): Promise<EmpresaDetalhada> {
    const limpos = Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== undefined)) as Prisma.TenantUpdateInput;
    try {
      const linha = await this.prisma.executar(ctx, t, (tx) => tx.tenant.update({ where: { id }, data: limpos, include: COM_NOME }));
      return paraEmpresa(linha);
    } catch (erro) {
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2025') throw new ErroNaoEncontrado('Empresa não encontrada.');
      throw erro;
    }
  }

  async revogarSessoes(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<void> {
    try {
      await this.prisma.executar(ctx, t, (tx) => tx.tenant.update({ where: { id }, data: { sessoesValidasDesde: new Date() }, select: { id: true } }));
    } catch (erro) {
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2025') throw new ErroNaoEncontrado('Empresa não encontrada.');
      throw erro;
    }
  }

  async lerSegredos(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<SegredosEmpresa | null> {
    const linha = await this.prisma.executar(ctx, t, (tx) =>
      tx.tenant.findUnique({ where: { id }, select: { uppchannelTokenCifrado: true } }),
    );
    return linha;
  }

  async listarEquipes(ctx: ContextoAcesso, tenantId: string, apenasAtivas: boolean): Promise<EquipeEmpresa[]> {
    const linhas = await this.prisma.executar(ctx, undefined, (tx) =>
      tx.equipe.findMany({ where: { tenantId, ...(apenasAtivas ? { ativa: true } : {}) }, orderBy: { nome: 'asc' } }),
    );
    return linhas.map(paraEquipe);
  }

  async buscarEquipe(ctx: ContextoAcesso, tenantId: string, equipeId: string, t?: TransacaoCtx): Promise<EquipeEmpresa | null> {
    const linha = await this.prisma.executar(ctx, t, (tx) => tx.equipe.findFirst({ where: { id: equipeId, tenantId } }));
    return linha ? paraEquipe(linha) : null;
  }
}
