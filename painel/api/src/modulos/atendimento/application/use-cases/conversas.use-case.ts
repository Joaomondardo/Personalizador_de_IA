import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import { comNomeAtualDoCanal, mudancasParaExibicao } from '../../../../compartilhado/domain/nome-do-canal';
import { ehPapelGestor } from '../../../../compartilhado/domain/papeis';
import { CANAL_UPPCHANNEL_GRAVADO } from '../../../../compartilhado/domain/canal-gravado';
import { CifraCredenciais } from '../../../../compartilhado/infrastructure/cifra';
import { AgentesApi } from '../../../agentes/application/api/agentes.api';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { CanaisApi } from '../../../canais/application/api/canais.api';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import {
  type AcaoRastro,
  type ConteudoRastro,
  LIMITE_CONVERSAS_MAXIMO,
  LIMITE_CONVERSAS_PADRAO,
  MAX_LINHAS_CONVERSA,
  lerConteudoRastro,
} from '../../domain/rastro';
import { RASTROS_REPOSITORIO, type LinhaRastro, type RastrosRepositorio } from '../ports/rastros-repositorio.port';

export interface ItemConversa {
  conversaId: string;
  canalTipo: string;
  /** Nulo quando a última linha não pôde ser decifrada. */
  contatoNome: string | null;
  /** Só na visão da Upp (para conferir com o UppChannel); a chave nem existe para o cliente. Nulo em linha antiga ou sem telefone. */
  contatoTelefone?: string | null;
  primeiraEm: Date;
  ultimaEm: Date;
  mensagens: number;
  falhas: number;
  ultimaCategoria: string;
  ultimaVersao: number;
}

export interface PaginaConversas {
  /**
   * Instante da lista (ISO, UTC, com microssegundos): todas as páginas mostram as conversas como estavam nele, então nada some nem repete
   * ao paginar. Conversas e mensagens posteriores aparecem ao recarregar (primeira página sem cursor).
   */
  ate: string;
  itens: ItemConversa[];
  proximoCursor: string | null;
}

/** Uma mensagem da linha do tempo. Com `indisponivel`, o conteúdo (mensagem, resposta, fontes...) vem nulo. */
export interface ItemLinhaDoTempo {
  id: string;
  criadoEm: Date;
  categoria: string;
  status: string | null;
  codigoFalha: string | null;
  encerramento: string | null;
  versao: { id: string; numero: number };
  mensagem: ConteudoRastro['mensagem'] | null;
  resposta: ConteudoRastro['resposta'] | null;
  fontes: ConteudoRastro['fontes'] | null;
  /** Só na visão da Upp (spec 4.3, SEC-08): a chave nem aparece para o cliente. */
  trechos?: ConteudoRastro['trechos'] | null;
  /** Só na visão da Upp (spec 4.3, SEC-08): a chave nem aparece para o cliente. */
  ferramentas?: ConteudoRastro['ferramentas'] | null;
  acoes: AcaoRastro[] | null;
  formatacao: ConteudoRastro['formatacao'];
  consumo: { tokensEntrada: number; tokensSaida: number; duracaoMs: number };
  requestId: string;
  indisponivel: boolean;
}

export interface ConversaDetalhe {
  conversaId: string;
  canalTipo: string;
  contatoNome: string | null;
  /** Só na visão da Upp. */
  contatoTelefone?: string | null;
  /**
   * Só na visão da Upp: de onde veio o telefone. `rastro`: guardado na conversa (desde 16/12/2026). `uppchannel`: conversa antiga, consultado
   * agora na sessão do UppChannel (não é gravado de volta). Nulo quando não há telefone.
   */
  contatoTelefoneOrigem?: OrigemTelefone | null;
  itens: ItemLinhaDoTempo[];
}

export type OrigemTelefone = 'rastro' | 'uppchannel';

/** Valores gravados em `execution_traces.canal_tipo` que são o UppChannel: só eles têm sessão a consultar. */
const CANAIS_UPPCHANNEL: readonly string[] = ['uppchannel', CANAL_UPPCHANNEL_GRAVADO];

/** O canal gravado com o nome antigo aparece com o nome atual, como no resto do produto. */
/**
 * Quem olha: `cliente` (gestor da própria empresa, sem ferramentas nem trechos) ou `upp` (conta
 * Upp numa empresa cliente, com tudo).
 */
export type AlvoConversas = { visao: 'cliente' } | { visao: 'upp'; tenantId: string };

const canalParaExibicao = (canal: string): string => mudancasParaExibicao(canal, 'canalTipo') as string;

function paraItem(l: LinhaRastro, c: ConteudoRastro | null, visao: AlvoConversas['visao']): ItemLinhaDoTempo {
  const upp = visao === 'upp';
  return {
    id: l.id,
    criadoEm: l.criadoEm,
    categoria: l.categoria,
    status: l.status,
    codigoFalha: l.codigoFalha,
    encerramento: l.encerramento,
    versao: { id: l.versaoId, numero: l.versaoNumero },
    mensagem: c ? c.mensagem : null,
    resposta: c ? c.resposta : null,
    fontes: c ? c.fontes : null,
    // Ferramentas e trechos são só da Upp (spec 4.3, SEC-08): para o cliente as chaves não existem.
    ...(upp ? { trechos: c ? c.trechos : null, ferramentas: c ? c.ferramentas : null } : {}),
    // Linhas antigas mostram o nome atual do canal. O nome da equipe de destino aparece para o gestor (decisão de 16/12/2026).
    acoes: c ? c.acoes.map((a) => ({ ...a, detalhe: comNomeAtualDoCanal(a.detalhe) })) : null,
    formatacao: c ? c.formatacao : null,
    consumo: { tokensEntrada: l.tokensEntrada, tokensSaida: l.tokensSaida, duracaoMs: l.duracaoMs },
    requestId: l.requestId,
    indisponivel: c === null,
  };
}

/**
 * Tela "Conversas": o que o agente recebeu, respondeu e usou em produção. Visão `cliente`: só o gestor, da empresa da sessão (a Upp
 * recebe 403 nessa rota). Visão `upp`: só MASTER e UPP, na empresa indicada, com ferramentas e trechos. Abrir uma conversa é leitura de
 * dado pessoal de contato: audita `conversa.visualizada` (só ids e o papel de quem abriu).
 */
@Injectable()
export class ConversasUseCase {
  private readonly logger = new Logger('Atendimento');

  constructor(
    @Inject(RASTROS_REPOSITORIO) private readonly repositorio: RastrosRepositorio,
    @Inject(AgentesApi) private readonly agentes: AgentesApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly cifra: CifraCredenciais,
    @Inject(CanaisApi) private readonly canais: CanaisApi,
  ) {}

  async listar(ctx: ContextoAcesso, alvo: AlvoConversas, agenteId: string, filtro: { limite?: number; cursor?: string; somenteFalhas?: boolean }): Promise<PaginaConversas> {
    ctx = await this.escopo(ctx, alvo, agenteId);
    const limite = Math.min(Math.max(filtro.limite ?? LIMITE_CONVERSAS_PADRAO, 1), LIMITE_CONVERSAS_MAXIMO);
    const pagina = await this.repositorio.listarConversas(ctx, agenteId, {
      limite,
      somenteFalhas: filtro.somenteFalhas ?? false,
      ...(filtro.cursor ? { cursor: filtro.cursor } : {}),
    });
    // Toda página da lista é auditada (inclusive "Carregar mais", marcada por `comCursor`): cada página expõe nomes de contatos, então cada
    // uma é um acesso a dado pessoal. Auditoria ANTES de devolver: se não der para registrar, a lista não sai (lança), como no detalhe.
    // Só ids, contagem e flags: nunca nome, telefone, texto, cursor bruto nem conversaId.
    await this.auditoria.registrar(ctx, {
      tipo: 'conversa.lista_visualizada',
      entidade: 'agent',
      entidadeId: agenteId,
      resumo: 'Lista de conversas do agente aberta na tela Conversas.',
      mudancas: {
        agenteId,
        empresa: ctx.exigirTenant(),
        quantidade: pagina.itens.length,
        comCursor: Boolean(filtro.cursor),
        somenteFalhas: filtro.somenteFalhas ?? false,
        papel: ctx.papel,
        visao: alvo.visao,
        ...(alvo.visao === 'upp' ? { telefoneExibido: true } : {}),
      },
      tenantId: ctx.exigirTenant(),
    });
    return {
      ate: pagina.ate,
      itens: pagina.itens.map((c) => {
        // Só a última linha de cada conversa é decifrada, para o nome do contato (e o telefone, só na visão da Upp).
        const contato = this.decifrar(c.ultimoConteudoCifrado)?.contato;
        return {
        conversaId: c.conversaId,
        canalTipo: canalParaExibicao(c.canalTipo),
        contatoNome: contato?.nome ?? null,
        ...(alvo.visao === 'upp' ? { contatoTelefone: contato?.telefone ?? null } : {}),
        primeiraEm: c.primeiraEm,
        ultimaEm: c.ultimaEm,
        mensagens: c.mensagens,
        falhas: c.falhas,
        ultimaCategoria: c.ultimaCategoria,
        ultimaVersao: c.ultimaVersao,
        };
      }),
      proximoCursor: pagina.proximoCursor,
    };
  }

  async obter(ctx: ContextoAcesso, alvo: AlvoConversas, agenteId: string, conversaId: string): Promise<ConversaDetalhe> {
    ctx = await this.escopo(ctx, alvo, agenteId);
    const linhas = await this.repositorio.linhasDaConversa(ctx, agenteId, conversaId, MAX_LINHAS_CONVERSA);
    if (linhas.length === 0) throw new ErroNaoEncontrado('Conversa não encontrada.');
    const lidas = linhas.map((l) => ({ linha: l, conteudo: this.decifrar(l.conteudoCifrado) }));
    const itens = lidas.map(({ linha, conteudo }) => paraItem(linha, conteudo, alvo.visao));
    const ultima = linhas[linhas.length - 1]!;
    // Nome do contato: o da linha mais recente que pôde ser decifrada.
    const contatoNome = [...lidas].reverse().find((x) => x.conteudo)?.conteudo?.contato.nome ?? null;
    // Telefone (só Upp): o da linha mais recente que o tem; linhas anteriores a 16/12/2026 não o guardaram.
    const doRastro = [...lidas].reverse().find((x) => x.conteudo?.contato.telefone)?.conteudo?.contato.telefone ?? null;
    // Conversa antiga do UppChannel sem telefone guardado: consulta a sessão no canal (só aqui, no detalhe: a lista faria N chamadas). Só
    // leitura, nunca gravada de volta (o rastro é imutável); falha, tempo esgotado ou formato desconhecido dão nulo sem derrubar a resposta.
    const consultarCanal = alvo.visao === 'upp' && !doRastro && CANAIS_UPPCHANNEL.includes(ultima.canalTipo);
    const doCanal = consultarCanal ? await this.telefoneNoCanal(ctx, ultima.canalTipo, conversaId) : null;
    const contatoTelefone = doRastro ?? doCanal;
    const contatoTelefoneOrigem: OrigemTelefone | null = doRastro ? 'rastro' : doCanal ? 'uppchannel' : null;
    // A linha do tempo junta o mesmo conversaId de todos os canais do agente (aceito pelo dono do produto). A auditoria registra o
    // canal quando é um só; com mais de um, `canalTipo` nulo e a lista `canais` (valores gravados, ordenados).
    const canais = [...new Set(linhas.map((l) => l.canalTipo))].sort();
    const canal = canais.length === 1 ? { canalTipo: canais[0]! } : { canalTipo: null, canais };
    // Auditoria ANTES de devolver o conteúdo: se não der para registrar o acesso, o conteúdo não sai (lança).
    await this.auditoria.registrar(ctx, {
      tipo: 'conversa.visualizada',
      entidade: 'agent',
      entidadeId: agenteId,
      resumo: 'Conversa do agente aberta na tela Conversas.',
      // Só ids, contagem e flags: nunca texto, nome ou telefone. `telefoneExibido`: a visão da Upp mostra o telefone do contato.
      // `telefoneConsultadoNoCanal`: o telefone foi pedido à sessão no UppChannel (achado ou não); o número nunca entra aqui.
      mudancas: {
        agenteId,
        conversaId,
        ...canal,
        mensagens: linhas.length,
        papel: ctx.papel,
        visao: alvo.visao,
        ...(alvo.visao === 'upp' ? { telefoneExibido: true } : {}),
        ...(consultarCanal ? { telefoneConsultadoNoCanal: true } : {}),
      },
      tenantId: ctx.exigirTenant(),
    });
    return {
      conversaId,
      canalTipo: canalParaExibicao(ultima.canalTipo),
      contatoNome,
      ...(alvo.visao === 'upp' ? { contatoTelefone, contatoTelefoneOrigem } : {}),
      itens,
    };
  }

  /** A API do canal já não lança; a proteção extra garante que nada daqui derrube o detalhe. Sem log do número. */
  private async telefoneNoCanal(ctx: ContextoAcesso, canalTipo: string, conversaId: string): Promise<string | null> {
    try {
      return await this.canais.consultarTelefoneDaSessao(ctx, canalTipo, conversaId);
    } catch (erro) {
      this.logger.warn(`Telefone não consultado no UppChannel (${erro instanceof Error ? erro.name : 'erro'}).`);
      return null;
    }
  }

  /** Falha ao decifrar (chave trocada, linha corrompida) não derruba a resposta: a linha sai como indisponível. Sem log de conteúdo. */
  private decifrar(cifrado: string): ConteudoRastro | null {
    try {
      const conteudo = lerConteudoRastro(this.cifra.decifrar(cifrado));
      if (!conteudo) this.logger.warn('Rastro indisponível: conteúdo decifrado em formato desconhecido.');
      return conteudo;
    } catch (erro) {
      this.logger.warn(`Rastro indisponível: não foi possível decifrar (${erro instanceof Error ? erro.name : 'erro'}).`);
      return null;
    }
  }

  /**
   * Devolve o contexto da empresa a consultar. Cliente: só o gestor, na empresa da sessão. Upp: só MASTER e UPP, entrando no escopo da
   * empresa indicada. Agente de outra empresa (ou inexistente) é 404, sem dizer qual.
   */
  private async escopo(ctx: ContextoAcesso, alvo: AlvoConversas, agenteId: string): Promise<ContextoAcesso> {
    let ctxT: ContextoAcesso;
    if (alvo.visao === 'cliente') {
      if (!ehPapelGestor(ctx.papel) || ctx.ehUpp) throw new ErroProibido();
      ctx.exigirTenant();
      ctxT = ctx;
    } else {
      if (!ctx.ehUpp) throw new ErroProibido();
      const empresa = await this.empresas.obterTenant(ctx, alvo.tenantId);
      if (!empresa) throw new ErroNaoEncontrado('Empresa não encontrada.');
      ctxT = ctx.paraTenant(alvo.tenantId);
    }
    await this.exigirAgente(ctxT, agenteId);
    return ctxT;
  }

  private async exigirAgente(ctx: ContextoAcesso, agenteId: string): Promise<void> {
    const resumos = await this.agentes.obterResumos(ctx, [agenteId]);
    if (!resumos.some((r) => r.agenteId === agenteId)) throw new ErroNaoEncontrado('Agente não encontrado.');
  }
}
