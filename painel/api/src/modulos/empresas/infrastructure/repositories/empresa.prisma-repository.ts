import { Injectable } from '@nestjs/common';
import { Prisma, type Equipe, type Tenant } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { EmpresaDetalhada, EquipeEmpresa } from '../../domain/empresa';
import type {
  EmpresaRepositorio,
  NovaEmpresa,
  NovaIntegracao,
  PatchEmpresa,
  SegredosEmpresa,
} from '../../domain/repositories/empresa-repositorio';

function paraEmpresa(t: Tenant): EmpresaDetalhada {
  return {
    id: t.id,
    slug: t.company,
    nome: t.nome,
    master: t.master,
    ativo: t.ativo,
    acessoHabilitado: t.acessoHabilitado,
    limiteAgentes: t.limiteAgentes,
    setor: t.setor,
    produtos: t.produtos,
    diferenciais: t.diferenciais,
    publicoAlvo: t.publicoAlvo,
    horarioAtendimento: t.horarioAtendimento,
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
    const linha = await this.prisma.executar(ctx, t, (tx) => tx.tenant.findUnique({ where: { id } }));
    return linha ? paraEmpresa(linha) : null;
  }

  async listar(ctx: ContextoAcesso, busca?: string): Promise<EmpresaDetalhada[]> {
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.tenant.findMany({ orderBy: [{ master: 'desc' }, { nome: 'asc' }] }));
    // Filtro feito aqui, e nao no LIKE do banco: "acao" acha "Ação" e "%" e "_" sao letras comuns, nao curingas.
    const dobrar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const termo = busca ? dobrar(busca.trim()) : '';
    return linhas.filter((l) => !termo || dobrar(l.nome).includes(termo)).map(paraEmpresa);
  }

  async criar(ctx: ContextoAcesso, dados: NovaEmpresa, t?: TransacaoCtx): Promise<EmpresaDetalhada> {
    try {
      const { slug, ...dadosSemSlug } = dados;
      // O id (uuid da conta no Uppchannel) é informado pela Upp: repetido é erro de negócio, não de geração.
      const existente = await this.prisma.executar(ctx, t, (tx) => tx.tenant.findUnique({ where: { id: dados.id }, select: { id: true } }));
      if (existente) throw new ErroConflito('Já existe uma empresa com este uuid de conta.', 'COMPANY_EM_USO');
      // Nasce com acesso desabilitado e limite 0 (padrões do schema): só o master libera.
      const linha = await this.prisma.executar(ctx, t, (tx) => tx.tenant.create({ data: { ...dadosSemSlug, company: slug } }));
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
      const linha = await this.prisma.executar(ctx, t, (tx) => tx.tenant.update({ where: { id }, data: limpos }));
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
