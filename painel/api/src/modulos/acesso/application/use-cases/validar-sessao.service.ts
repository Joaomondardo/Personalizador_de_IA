import { Inject, Injectable } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EVENTO_SESSAO_INVALIDADA } from '../../../../compartilhado/domain/evento';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import type { DadosSessao, ResolucaoSessao } from '../../../../compartilhado/http/sessao.service';
import { AMBIENTE, type Ambiente, aceitaPessoasFicticias } from '../../../../compartilhado/infrastructure/ambiente';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import {
  ADMINISTRADORES_UPP_REPOSITORIO,
  type AdministradoresUppRepositorio,
} from '../../domain/repositories/administradores-upp-repositorio';
import { atorDaEntrada } from '../../domain/services/link-entrada';
import { type ConcessaoDaPessoa, papelDaSessao } from '../../domain/services/papel-da-sessao';

const VALIDADE_CACHE_MS = 15_000;
const LIMITE_ENTRADAS = 2_000;

interface Resultado {
  contaValida: boolean;
  /** Marcador de revogação da conta (ms): cookie emitido antes dele não vale. */
  revogadasAntesDeMs: number;
  /** Estado da pessoa no livro (só conta Upp com entrada assinada). */
  concessao: ConcessaoDaPessoa | null;
  ate: number;
}

/**
 * Confere a cada requisição que a sessão ainda vale e decide o papel (P9): a conta existe e está ativa, o tipo do cookie
 * bate com `tenants.master`, para cliente o acesso segue habilitado e o cookie é posterior a `tenants.sessoes_validas_desde`.
 *
 * - Conta cliente: `CLIENTE_GESTOR`. Chave do cache `tenantId|tipo` (clientes com `pessoaId` diferentes compartilham a entrada).
 * - Conta Upp sem assinatura: exige `sub = tid`, nunca consulta o livro, `UPP_SEM_ACESSO`.
 * - Conta Upp assinada: exige `sub = atorDaEntrada(tid, pessoa.id)`, lê o livro e aplica `papelDaSessao`.
 * - Falha ao ler o livro: 503 e nada no cache (C4). Nunca dá acesso por engano.
 *
 * Cache em memória de 15 s com contador de geração: uma consulta só grava no cache se nenhuma invalidação ocorreu durante
 * o `await` (SEC-6). Limpo na hora pelas mudanças feitas neste processo; em mais de um processo, vale o teto de 15 s (C10).
 */
@Injectable()
export class ValidarSessaoService {
  private readonly cache = new Map<string, Resultado>();
  private geracaoGeral = 0;
  private readonly geracaoPorChave = new Map<string, number>();
  private readonly aceitaFicticios: boolean;

  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    @Inject(ADMINISTRADORES_UPP_REPOSITORIO) private readonly livro: AdministradoresUppRepositorio,
    private readonly eventos: EmissorEventos,
    @Inject(AMBIENTE) ambiente: Ambiente,
  ) {
    this.aceitaFicticios = aceitaPessoasFicticias(ambiente);
  }

  /** `null` = sessão inválida (401). Pode lançar `ErroIndisponivel('SESSAO_INDISPONIVEL')`. */
  async resolver(dados: DadosSessao): Promise<ResolucaoSessao | null> {
    const contaMaster = dados.tipo === 'UPP';
    const pessoaId = dados.pessoa?.id;
    if (contaMaster) {
      // Vínculo do cookie (SEC-13): quem não segue a regra não tem sessão.
      if (dados.assinada) {
        if (!pessoaId || dados.ator !== atorDaEntrada(dados.tenantId, pessoaId)) return null;
      } else if (dados.ator !== dados.tenantId) {
        return null;
      }
    }
    const assinadaComPessoa = contaMaster && dados.assinada && pessoaId ? pessoaId : undefined;
    const chave = !contaMaster ? `${dados.tenantId}|CLIENTE` : assinadaComPessoa ? `${dados.tenantId}|UPP|1|${assinadaComPessoa}` : `${dados.tenantId}|UPP|0`;

    const agora = Date.now();
    let r = this.cache.get(chave);
    if (!r || r.ate <= agora) {
      const marca = this.marca(assinadaComPessoa);
      const lido = await this.conferir(dados, assinadaComPessoa);
      r = { ...lido, ate: agora + VALIDADE_CACHE_MS };
      // Só grava se nada foi invalidado durante a consulta; a resposta desta requisição ainda vale para ela.
      if (marca === this.marca(assinadaComPessoa)) {
        if (this.cache.size >= LIMITE_ENTRADAS) this.cache.clear();
        this.cache.set(chave, r);
      }
    }
    // O marcador e a decisão do papel entram a cada requisição: o cache guarda o dado, não a decisão sobre este cookie.
    if (!r.contaValida || dados.emitidaEmMs < r.revogadasAntesDeMs) return null;
    const papel = papelDaSessao({
      contaMaster,
      assinada: dados.assinada,
      pessoaId: assinadaComPessoa ?? null,
      concessao: r.concessao,
      emitidaEmMs: dados.emitidaEmMs,
      aceitaFicticios: this.aceitaFicticios,
    });
    if (papel === null) return null;
    if (papel === 'MASTER' || papel === 'UPP') {
      // SEC-9: o nome do autor da conta Upp vem do livro, não do link.
      return { papel, usuarioId: dados.ator, usuarioNome: r.concessao?.rotulo ?? '' };
    }
    return { papel, usuarioId: dados.ator, usuarioNome: dados.nome };
  }

  /** Encerra as sessões de uma conta: limpa o cache e fecha as conexões SSE dela. */
  invalidarConta(tenantId: string): void {
    this.geracaoGeral++;
    for (const chave of this.cache.keys()) if (chave.startsWith(`${tenantId}|`)) this.cache.delete(chave);
    this.eventos.emitir({ nome: EVENTO_SESSAO_INVALIDADA, tenantId, dados: { tenantId } });
  }

  /**
   * Revogação de uma pessoa da conta Upp: a geração sobe (consulta em andamento não grava) e as entradas dela saem do cache.
   * Não emite evento: quem revoga emite `sessao.invalidada` só com `usuarioId`, depois do commit (SEC-14).
   */
  invalidarPessoa(pessoaId: string): void {
    this.geracaoPorChave.set(`p:${pessoaId}`, (this.geracaoPorChave.get(`p:${pessoaId}`) ?? 0) + 1);
    for (const chave of this.cache.keys()) {
      const partes = chave.split('|');
      if (partes.length === 4 && partes[1] === 'UPP' && partes[3] === pessoaId) this.cache.delete(chave);
    }
  }

  invalidarTudo(): void {
    this.geracaoGeral++;
    this.cache.clear();
  }

  private marca(pessoaId?: string): string {
    return `${this.geracaoGeral}:${pessoaId ? (this.geracaoPorChave.get(`p:${pessoaId}`) ?? 0) : 0}`;
  }

  private async conferir(dados: DadosSessao, pessoaId: string | undefined): Promise<Omit<Resultado, 'ate'>> {
    const ctx = ContextoAcesso.sistema('validar-sessao');
    const conta = await this.empresas.obterTenant(ctx, dados.tenantId);
    if (!conta || !conta.ativo) return { contaValida: false, revogadasAntesDeMs: 0, concessao: null };
    const revogadasAntesDeMs = conta.sessoesValidasDesde.getTime();
    // O tipo é derivado de `tenants.master`: cookie com tipo que não bate com a conta não vale.
    if ((dados.tipo === 'UPP') !== conta.master) return { contaValida: false, revogadasAntesDeMs, concessao: null };
    if (!conta.master) return { contaValida: conta.acessoHabilitado, revogadasAntesDeMs, concessao: null };
    // Conta Upp: o livro só é consultado com entrada assinada e `pessoaId`. Erro aqui é 503 e nada vai ao cache (C4, R-B1).
    const concessao = pessoaId ? await this.livro.estadoDaPessoa(ctx, pessoaId) : null;
    return { contaValida: true, revogadasAntesDeMs, concessao };
  }
}
