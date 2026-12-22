import {
  type Canal,
  type CanalAcoes,
  type CanalAtendimentos,
  type CanalCatalogo,
  type CanalEntrada,
  type CanalSaida,
  type CredenciaisCanal,
  type MensagemEntrante,
  type RequisicaoBruta,
  type ResultadoAcaoCanal,
  type ResultadoCatalogo,
  type ResultadoPainel,
  type CategoriaFalhaPainel,
  type FalhaPainel,
  type ResultadoValidacao,
} from '../../../domain/canal';
import { dentroDaJanela } from '../../../domain/services/verificacoes-webhook';
import { type ClienteUppchannel, type RespostaUppchannel } from './cliente-uppchannel';
import {
  atendimentoForaDoFiltro,
  idDoCanalSeguro,
  instanteDoEvento,
  lerContato,
  lerIdDoCard,
  lerMotivosDePerda,
  lerPainel,
  lerNomes,
  lerPaginaAtendimentos,
  lerPaginaItens,
  lerTelefoneDaSessao,
  normalizarEventoUppchannel,
  requisicaoAnotarCard,
  requisicaoAtualizarContato,
  requisicaoConcluir,
  requisicaoConsultarContato,
  requisicaoCriarCard,
  requisicaoEnviarMensagem,
  requisicaoListarAtendimentos,
  requisicaoNomes,
  requisicaoListarCatalogo,
  requisicaoMotivosDePerda,
  requisicaoMoverCard,
  requisicaoObterPainel,
  requisicaoObterSessao,
  requisicaoResultadoCard,
  requisicaoTransferir,
  telefoneParaConsulta,
} from './mapeamento-uppchannel';

const SEM_CONFIG = 'A integração com o Uppchannel não está configurada para esta empresa.';
const SEM_TELEFONE = 'Não foi possível consultar o contato: o telefone dele não está disponível nesta conversa.';
const CONVERSA_ID_INVALIDO = 'O identificador da conversa não é válido. Nada foi enviado nem alterado.';
const CARD_ID_INVALIDO = 'O identificador do card vinculado a esta conversa não é válido. Nada foi alterado.';
const SEM_TELEFONE_ATUALIZAR = 'Não foi possível atualizar o contato: o telefone dele não está disponível nesta conversa.';

/** Mesmos tetos do adaptador de equipes: 10 páginas de 100 itens, até 500 itens por lista. */
export const MAX_PAGINAS_CATALOGO = 10;
export const MAX_ITENS_CATALOGO = 1000;

type Desfecho = 'ok' | 'recusada' | 'repetir' | 'incerta';

/**
 * TRADE-OFFS CONHECIDOS (a confirmar com o Uppchannel):
 * - Repetir qualquer chamada depois de 408/5xx/queda de rede pode DUPLICAR o efeito: a idempotência da API do Uppchannel é desconhecida
 *   e o resultado é incerto. Só se repete o que comprovadamente não chegou a ser executado: 429 e falha de CONEXÃO antes do envio.
 *   Transferir/concluir incertos não são repetidos (viram "não confirmada").
 * - A janela anti-replay (10 min) só vale quando o payload traz timestamp; sem ele, só o caminho secreto do webhook protege.
 *
 * 2xx: ok. 4xx (menos 408/429): recusada de vez. 429: não executou, vale repetir. 408, 5xx, queda de rede depois do envio e
 * tempo esgotado: pode ou não ter executado (incerta; no envio de mensagem, o chamador pode repetir). Falha de conexão antes do envio:
 * nada foi enviado (repetir é seguro; sem repetição vira incerta, por cautela).
 */
function desfecho(r: RespostaUppchannel): Desfecho {
  if (r.status === null) return 'incerta';
  if (r.status >= 200 && r.status < 300) return 'ok';
  if (r.status === 429) return 'repetir';
  if (r.status === 408 || r.status >= 500) return 'incerta';
  return 'recusada';
}

function detalheDeFalha(r: RespostaUppchannel, desf: Desfecho, acao: string): string {
  if (r.falhaRede === 'tempo') return `O Uppchannel não respondeu a tempo ao ${acao}.`;
  if (r.falhaRede === 'rede' || r.falhaRede === 'conexao') return `Não foi possível falar com o Uppchannel para ${acao}.`;
  if (r.status === 401 || r.status === 403) return `O Uppchannel não aceitou as credenciais da empresa para ${acao}.`;
  if (desf === 'repetir') return `O Uppchannel pediu para aguardar (muitas chamadas) ao ${acao}.`;
  return `O Uppchannel recusou o pedido para ${acao} (HTTP ${r.status}).`;
}

/**
 * Prefixo obrigatório de "não confirmada": o motor e `ExecucaoApi` reconhecem esse texto para o
 * atendimento não repetir a ação às cegas.
 */
function resultadoDeAcao(r: RespostaUppchannel, acao: string, feito: string): ResultadoAcaoCanal {
  const d = desfecho(r);
  if (d === 'ok') return { sucesso: true, detalhe: feito };
  const repetivelComSeguranca = repetirSemRisco(r, d);
  if (d === 'incerta') return { sucesso: false, incerta: true, detalhe: `Ação não confirmada: ${detalheDeFalha(r, d, acao)}`, ...(repetivelComSeguranca ? { repetivelComSeguranca } : {}) };
  return { sucesso: false, detalhe: detalheDeFalha(r, d, acao), ...(repetivelComSeguranca ? { repetivelComSeguranca } : {}) };
}

/**
 * Pode repetir a chamada sem risco de a ação acontecer duas vezes? SÓ quando se sabe que não foi executada: 429 (o Uppchannel nem tentou)
 * e falha de conexão ANTES do envio (recusada, nome não achado, tempo de conexão). 5xx, queda de rede depois do envio, tempo esgotado e 408
 * não: o pedido pode ter sido executado e a resposta é que não voltou (viram "incerta"). Recusa 4xx é definitiva.
 */
function repetirSemRisco(r: RespostaUppchannel, d: Desfecho): boolean {
  return d === 'repetir' || r.falhaRede === 'conexao';
}

class EntradaUppchannel implements CanalEntrada {
  readonly tipo = 'uppchannel' as const;

  validar(req: RequisicaoBruta, credenciais: CredenciaisCanal, agora: Date = new Date()): ResultadoValidacao {
    try {
      this.normalizar(req.corpo);
    } catch {
      return { valido: false, motivo: 'PAYLOAD_INVALIDO' };
    }
    // Sem instante no evento não há como aplicar a janela (formato real a confirmar): segue sem janela.
    const instante = instanteDoEvento(req.corpo);
    if (instante && !dentroDaJanela(instante, agora)) return { valido: false, motivo: 'FORA_DA_JANELA' };
    return { valido: true };
  }

  normalizar(payload: unknown): MensagemEntrante {
    return normalizarEventoUppchannel(payload);
  }
}

/** Adaptador Uppchannel (entrada, saída e ações). NÃO verificado contra o serviço real. */
export class CanalUppchannel implements Canal {
  readonly tipo = 'uppchannel' as const;
  readonly entrada: CanalEntrada = new EntradaUppchannel();

  readonly saida: CanalSaida = {
    enviarMensagem: async (cred, envio) => {
      if (!cred.uppchannelToken) return { sucesso: false, detalhe: SEM_CONFIG };
      if (!idDoCanalSeguro(envio.conversaId)) return { sucesso: false, detalhe: CONVERSA_ID_INVALIDO };
      const r = await this.cliente.chamar(cred, requisicaoEnviarMensagem(envio.conversaId, envio.texto));
      const d = desfecho(r);
      if (d === 'ok') return { sucesso: true, detalhe: 'Mensagem enviada.' };
      return { sucesso: false, detalhe: detalheDeFalha(r, d, 'enviar a mensagem'), transitorio: d === 'repetir' || d === 'incerta' };
    },
  };

  readonly acoes: CanalAcoes = {
    consultarContato: async (cred, _conversaId, telefone) => {
      if (!cred.uppchannelToken) return { sucesso: false, detalhe: SEM_CONFIG, dados: null };
      // A API consulta o contato pelo telefone. Sem telefone utilizável a API nem é chamada (e o telefone nunca entra no texto da falha).
      const numero = telefoneParaConsulta(telefone);
      if (!numero) return { sucesso: false, detalhe: SEM_TELEFONE, dados: null };
      const r = await this.cliente.chamar(cred, requisicaoConsultarContato(numero));
      const d = desfecho(r);
      if (d !== 'ok') return { sucesso: false, detalhe: detalheDeFalha(r, d, 'consultar o contato'), dados: null };
      const dados = lerContato(r.corpo);
      return dados
        ? { sucesso: true, detalhe: 'Contato consultado.', dados: { ...dados, telefone: dados.telefone || (telefone ?? '') } }
        : { sucesso: false, detalhe: 'O Uppchannel respondeu sem os dados do contato.', dados: null };
    },
    // Só a chamada ao canal: a despedida (mensagem) é enviada ANTES, uma vez, pelo gateway de ações. Aqui nenhuma mensagem sai.
    transferir: async (cred, conversaId, destino) => {
      if (!cred.uppchannelToken) return { sucesso: false, detalhe: SEM_CONFIG };
      if (!idDoCanalSeguro(conversaId)) return { sucesso: false, detalhe: CONVERSA_ID_INVALIDO };
      return resultadoDeAcao(await this.cliente.chamar(cred, requisicaoTransferir(conversaId, destino)), 'transferir o atendimento', 'Atendimento transferido.');
    },
    concluir: async (cred, conversaId, csat) => {
      if (!cred.uppchannelToken) return { sucesso: false, detalhe: SEM_CONFIG };
      if (!idDoCanalSeguro(conversaId)) return { sucesso: false, detalhe: CONVERSA_ID_INVALIDO };
      return resultadoDeAcao(await this.cliente.chamar(cred, requisicaoConcluir(conversaId, csat)), 'concluir o atendimento', 'Atendimento concluído.');
    },
    atualizarContato: async (cred, _conversaId, telefone, alteracoes) => {
      if (!cred.uppchannelToken) return { sucesso: false, detalhe: SEM_CONFIG };
      // Como na consulta: o contato é achado pelo telefone da conversa. Sem telefone utilizável a API nem é chamada (e o telefone nunca entra no texto).
      const numero = telefoneParaConsulta(telefone);
      if (!numero) return { sucesso: false, detalhe: SEM_TELEFONE_ATUALIZAR };
      return resultadoDeAcao(await this.cliente.chamar(cred, requisicaoAtualizarContato(numero, alteracoes)), 'atualizar o contato', 'Contato atualizado.');
    },
    criarCard: async (cred, pedido) => {
      if (!cred.uppchannelToken) return { sucesso: false, detalhe: SEM_CONFIG };
      const r = await this.cliente.chamar(cred, requisicaoCriarCard(pedido));
      const base = resultadoDeAcao(r, 'criar o card', 'Card criado.');
      if (!base.sucesso) return base;
      // A CONFIRMAR: onde vem o id do card. Sem ele o card existe (2xx) mas não dá para vinculá-lo à conversa: resultado incerto, nunca repetido.
      const cardId = lerIdDoCard(r.corpo);
      return cardId ? { ...base, cardId } : { sucesso: false, incerta: true, detalhe: 'Ação não confirmada: o Uppchannel respondeu sem identificar o card criado.' };
    },
    moverCard: async (cred, cardId, etapaId) => {
      if (!cred.uppchannelToken) return { sucesso: false, detalhe: SEM_CONFIG };
      if (!idDoCanalSeguro(cardId)) return { sucesso: false, detalhe: CARD_ID_INVALIDO };
      return resultadoDeAcao(await this.cliente.chamar(cred, requisicaoMoverCard(cardId, etapaId)), 'mover o card', 'Card movido de etapa.');
    },
    anotarCard: async (cred, cardId, texto) => {
      if (!cred.uppchannelToken) return { sucesso: false, detalhe: SEM_CONFIG };
      if (!idDoCanalSeguro(cardId)) return { sucesso: false, detalhe: CARD_ID_INVALIDO };
      return resultadoDeAcao(await this.cliente.chamar(cred, requisicaoAnotarCard(cardId, texto)), 'anotar no card', 'Anotação registrada no card.');
    },
    marcarResultadoCard: async (cred, cardId, resultado, motivoId) => {
      if (!cred.uppchannelToken) return { sucesso: false, detalhe: SEM_CONFIG };
      if (!idDoCanalSeguro(cardId)) return { sucesso: false, detalhe: CARD_ID_INVALIDO };
      return resultadoDeAcao(
        await this.cliente.chamar(cred, requisicaoResultadoCard(cardId, resultado, motivoId)),
        'marcar o resultado do card',
        resultado === 'ganho' ? 'Card marcado como ganho.' : 'Card marcado como perdido.',
      );
    },
    // Leitura para a tela Conversas da Upp: qualquer coisa fora de 2xx com telefone legível vira `null` (nunca lança, nunca repete às
    // cegas além da troca de forma do token no 401, que o cliente já faz). Sem token ou id inseguro, a API nem é chamada.
    telefoneDaSessao: async (cred, conversaId, opcoes = {}) => {
      if (!cred.uppchannelToken || !idDoCanalSeguro(conversaId)) return null;
      try {
        const r = await this.cliente.chamar(cred, requisicaoObterSessao(conversaId), opcoes);
        if (r.status === null || r.status < 200 || r.status >= 300) return null;
        return lerTelefoneDaSessao(r.corpo);
      } catch {
        // O limite de taxa (fila) pode falhar: na leitura isso só significa "sem telefone".
        return null;
      }
    },
  };

  readonly catalogo: CanalCatalogo = {
    listar: async (cred, recurso): Promise<ResultadoCatalogo> => {
      if (!cred.uppchannelToken) return { sucesso: false, itens: [] };
      const itens: ResultadoCatalogo['itens'] = [];
      for (let pagina = 1; pagina <= MAX_PAGINAS_CATALOGO; pagina++) {
        const r = await this.cliente.chamar(cred, requisicaoListarCatalogo(recurso, pagina));
        if (r.status === null || r.status < 200 || r.status >= 300) return { sucesso: false, itens: [] };
        const lida = lerPaginaItens(r.corpo, pagina);
        // Veio com itens mas nenhum reconhecido: o formato mudou ou foi mal suposto. Lista vazia de verdade é válida.
        if (!lida || (lida.itensRecebidos > 0 && lida.itens.length === 0 && itens.length === 0)) return { sucesso: false, itens: [] };
        for (const i of lida.itens) {
          if (itens.length >= MAX_ITENS_CATALOGO) break;
          if (!itens.some((x) => x.id === i.id)) itens.push(i);
        }
        if (!lida.temMais || itens.length >= MAX_ITENS_CATALOGO || lida.itensRecebidos === 0) break;
      }
      return { sucesso: true, itens };
    },
    // Só o status decide; do corpo, apenas se é JSON (uma página de manutenção com 200 não prova que a chave vale).
    testarLigacao: async (cred, { tempoLimiteMs }) => {
      const r = await this.cliente.chamar(cred, requisicaoListarCatalogo('equipes', 1), { tempoLimiteMs });
      if (r.status === 401 || r.status === 403) return 'RECUSADA';
      return r.status !== null && r.status >= 200 && r.status < 300 && r.corpo !== null ? 'FUNCIONOU' : 'INDISPONIVEL';
    },
    // Mesmos endpoints e mesmo retorno de antes; a falha agora diz qual consulta falhou e como (pendência 4.12), sem corpo, token nem id.
    obterPainel: async (cred, painelId): Promise<ResultadoPainel> => {
      if (!cred.uppchannelToken || !idDoCanalSeguro(painelId)) return { sucesso: false, painel: null };
      const falhou = (etapa: FalhaPainel['etapa'], categoria: CategoriaFalhaPainel, status: number | null, inicio: number): ResultadoPainel => ({
        sucesso: false,
        painel: null,
        falha: { etapa, categoria, status, duracaoMs: Date.now() - inicio },
      });
      const semResposta = (r: RespostaUppchannel): CategoriaFalhaPainel => (r.falhaRede === 'tempo' ? 'timeout' : 'rede');
      const fora2xx = (r: RespostaUppchannel) => r.status === null || r.status < 200 || r.status >= 300;

      const inicioPainel = Date.now();
      const rp = await this.cliente.chamar(cred, requisicaoObterPainel(painelId));
      if (rp.status === null) return falhou('painel', semResposta(rp), null, inicioPainel);
      if (fora2xx(rp)) return falhou('painel', 'painel_http', rp.status, inicioPainel);
      const painel = lerPainel(rp.corpo, painelId);
      if (!painel) return falhou('painel', 'painel_formato', rp.status, inicioPainel);

      const inicioMotivos = Date.now();
      const rm = await this.cliente.chamar(cred, requisicaoMotivosDePerda(painelId));
      if (rm.status === null) return falhou('motivos', semResposta(rm), null, inicioMotivos);
      if (fora2xx(rm)) return falhou('motivos', 'motivos_http', rm.status, inicioMotivos);
      const motivos = lerMotivosDePerda(rm.corpo);
      if (!motivos) return falhou('motivos', 'motivos_formato', rm.status, inicioMotivos);
      return { sucesso: true, painel: { ...painel, motivosPerda: motivos } };
    },
  };

  readonly atendimentos: CanalAtendimentos = {
    listar: async (cred, filtro, pagina) => {
      const falhou = (motivo: string, tokenInvalido = false) => ({ sucesso: false as const, motivo, tokenInvalido });
      if (!cred.uppchannelToken) return falhou('sem_token');
      const r = await this.cliente.chamar(cred, requisicaoListarAtendimentos(filtro, pagina));
      if (r.status === null) return falhou(r.falhaRede === 'tempo' ? 'tempo_esgotado' : 'sem_conexao');
      if (r.status < 200 || r.status >= 300) return falhou(`http_${r.status}`, r.status === 401 || r.status === 403);
      const lida = lerPaginaAtendimentos(r.corpo);
      if (!lida) return falhou('formato_inesperado');
      if (lida.itens.some((i) => atendimentoForaDoFiltro(i, filtro))) return falhou('filtro_ignorado');
      return { sucesso: true, ...lida };
    },
    nomes: async (cred, recurso) => {
      if (!cred.uppchannelToken) return { sucesso: false, itens: [] };
      const r = await this.cliente.chamar(cred, requisicaoNomes(recurso));
      const itens = r.status !== null && r.status >= 200 && r.status < 300 ? lerNomes(r.corpo, recurso) : null;
      return itens ? { sucesso: true, itens } : { sucesso: false, itens: [] };
    },
  };

  constructor(private readonly cliente: ClienteUppchannel) {}
}
