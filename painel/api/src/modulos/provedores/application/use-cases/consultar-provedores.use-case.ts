import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { CifraCredenciais } from '../../../../compartilhado/infrastructure/cifra';
import { ErroConflito } from '../../../../compartilhado/domain/erros';
import type { ChaveEmbedding, Provedor, ProvedorArmazenado, ProvedorDisponivel, ProvedorParaRespostaDeBase } from '../../domain/provedor';
import { paraProvedor, paraProvedorDisponivel } from '../../domain/services/visoes-provedor';
import { PROVEDORES_REPOSITORIO, type ProvedoresRepositorio } from '../ports/provedores-repositorio.port';

type ProvedorComChave = ProvedorArmazenado & { credencialCifrada: string };

const DEMONSTRACAO_SEM_CHAVE: ChaveEmbedding = { modelo: 'demo-hash-v1', chave: null, provedorId: null, chaveDaEmpresa: false };

/** Leituras usadas por outros módulos e pelo editor do cliente. Nenhuma devolve a credencial. */
@Injectable()
export class ConsultarProvedoresUseCase {
  constructor(
    @Inject(PROVEDORES_REPOSITORIO) private readonly repositorio: ProvedoresRepositorio,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    private readonly cifra: CifraCredenciais,
  ) {}

  async obterAtivo(ctx: ContextoAcesso, provedorId: string, t?: TransacaoCtx): Promise<Provedor | null> {
    const p = await this.repositorio.obter(ctx, provedorId, t);
    return p?.ativo ? paraProvedor(p) : null;
  }

  /** Só ativos; o provedor de demonstração só aparece com MODO_DEMONSTRACAO=true. */
  async listarDisponiveis(ctx: ContextoAcesso): Promise<ProvedorDisponivel[]> {
    const ativos = await this.repositorio.listarAtivos(ctx);
    return ativos
      .filter((p) => p.tipo !== 'demonstracao' || this.ambiente.MODO_DEMONSTRACAO)
      .map(paraProvedorDisponivel);
  }

  /**
   * Chave OpenAI da leitura de imagem e de PDF escaneado: a mesma escolha de `chaveParaEmbedding` (a da empresa, se houver; senão, a da
   * Upp). Cada leitura é paga: em modo demonstração não devolve chave nenhuma, nem a que estiver cadastrada.
   */
  async chaveParaVisao(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ChaveEmbedding> {
    ctx.exigirTenant();
    if (this.ambiente.MODO_DEMONSTRACAO) return { ...DEMONSTRACAO_SEM_CHAVE };
    const openai = this.escolherOpenaiComChave(ctx, await this.repositorio.listarAtivos(ctx, t));
    if (!openai) throw new ErroConflito('Nenhuma chave OpenAI está cadastrada para ler imagens e PDF escaneado.', 'PROVEDOR_SEM_CHAVE');
    return this.abrirChave(openai);
  }

  /** OpenAI com chave cadastrada; senão `demo-hash-v1` em modo demonstração; senão erro claro. */
  async chaveParaEmbedding(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ChaveEmbedding> {
    const openai = this.escolherOpenaiComChave(ctx, await this.repositorio.listarAtivos(ctx, t));
    if (openai) return this.abrirChave(openai);
    if (this.ambiente.MODO_DEMONSTRACAO) return { ...DEMONSTRACAO_SEM_CHAVE };
    throw new ErroConflito('Cadastre a chave do provedor OpenAI em Provedores para processar bases de conhecimento.', 'PROVEDOR_SEM_CHAVE');
  }

  /**
   * Chave para a checagem de conflito das regras (DEV-364; decisão do João, 21/12: a chave é a da Upp, porque a empresa não tem onde cadastrar
   * a dela). Mesma escolha de `chaveParaEmbedding` (`escolherOpenaiComChave`: a da empresa, se houver, senão a da Upp), mas SEM o `demo-hash-v1`
   * de demonstração: em demonstração a checagem nem pede chave (o adaptador de demonstração não a usa). Sem chave: PROVEDOR_SEM_CHAVE.
   */
  async chaveParaChecagem(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ChaveEmbedding> {
    const openai = this.escolherOpenaiComChave(ctx, await this.repositorio.listarAtivos(ctx, t));
    if (!openai) throw new ErroConflito('Não há chave do provedor OpenAI para conferir as regras.', 'PROVEDOR_SEM_CHAVE');
    return this.abrirChave(openai);
  }

  /**
   * Provedor e modelo da resposta do "Testar base": o MESMO provedor de `chaveParaEmbedding` (escolha única, `escolherOpenaiComChave`) e o
   * modelo marcado como recomendado (`formatacao`) ou o primeiro do catálogo. Sem chave e com MODO_DEMONSTRACAO, o de demonstração. `null` se
   * não há provedor utilizável (sem chave, ou sem modelo no catálogo). Quando quem testa é a equipe Upp, só vale a chave da Upp (João, 21/12).
   * Não decifra a chave: ela só é lida pelo motor.
   */
  async provedorParaRespostaDeBase(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ProvedorParaRespostaDeBase | null> {
    const todos = await this.repositorio.listarAtivos(ctx, t);
    const openai = this.escolherOpenaiComChave(ctx, ctx.ehUpp ? todos.filter((p) => p.tenantId === null) : todos);
    if (openai) {
      const modelo = openai.modelos.find((m) => m.formatacao) ?? openai.modelos[0];
      if (!modelo) return null;
      // Modelo de raciocínio: esforço baixo e sem temperatura; os demais: temperatura 0.
      const esforco = modelo.raciocinio ? (modelo.esforcos.includes('low') ? 'low' : (modelo.esforcos[0] ?? null)) : null;
      return { provedorId: openai.id, nome: openai.nome, tipo: 'openai', modelo: modelo.id, esforco, temperatura: modelo.raciocinio ? null : 0 };
    }
    if (this.ambiente.MODO_DEMONSTRACAO) return { provedorId: null, nome: 'Demonstração', tipo: 'demonstracao', modelo: 'demonstracao', esforco: null, temperatura: null };
    return null;
  }

  /** Chave da empresa do contexto primeiro, depois a da Upp (`tenantId` nulo); nunca a de outra empresa, mesmo que a consulta a traga. */
  private escolherOpenaiComChave(ctx: ContextoAcesso, ativos: ProvedorArmazenado[]): ProvedorComChave | undefined {
    const comChave = ativos.filter((p): p is ProvedorComChave => p.tipo === 'openai' && p.credencialCifrada !== null);
    return comChave.find((p) => p.tenantId !== null && p.tenantId === ctx.tenantId) ?? comChave.find((p) => p.tenantId === null);
  }

  /** Chave ilegível é erro, e não motivo para usar a da Upp no lugar da chave da empresa. */
  private abrirChave(p: ProvedorComChave): ChaveEmbedding {
    try {
      return { modelo: 'text-embedding-3-small', chave: this.cifra.decifrar(p.credencialCifrada), provedorId: p.id, chaveDaEmpresa: p.tenantId !== null };
    } catch {
      throw new ErroConflito('A chave do provedor OpenAI não pôde ser lida. Cadastre a chave novamente em Provedores.', 'PROVEDOR_CHAVE_ILEGIVEL');
    }
  }
}
