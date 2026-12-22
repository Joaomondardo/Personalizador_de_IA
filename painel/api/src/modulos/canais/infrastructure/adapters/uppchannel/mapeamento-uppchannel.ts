/**
 * ================================================================================================
 * A CONFIRMAR COM A DOCUMENTAÇÃO DO UPPCHANNEL.
 *
 * ENTRADA: o formato do evento do Uppchannel foi confirmado em 13/12/2026 com um evento real (ver "entrada").
 * SAÍDA E AÇÕES: envio de mensagem, transferência, conclusão, consulta de contato por telefone e listagem de equipes
 * têm caminho e método CONFIRMADOS pela documentação da API (13/12/2026). O FORMATO DAS RESPOSTAS de contato e de
 * equipes NÃO foi confirmado: é lido de forma tolerante e marcado "A CONFIRMAR" abaixo. Nada foi verificado contra o
 * serviço real (docs/architecture.md, seção 9).
 * Ele é o ÚNICO lugar com esse conhecimento: corrigir aqui não afeta o resto do módulo.
 * ================================================================================================
 */
import { z } from 'zod';
import type { RegraCsat } from '../../../../../compartilhado/domain/config-acoes';
import {
  type AlteracoesContato,
  type AtendimentoCanal,
  type DestinoTransferenciaCanal,
  ErroPayloadInvalido,
  type DadosContato,
  type FiltroAtendimentos,
  type MensagemEntrante,
  type PainelCanal,
  type PedidoCriarCardCanal,
  type RecursoCatalogo,
  type ResultadoCardCrm,
  type TipoMensagem,
} from '../../../domain/canal';
import { idDeCaminhoSeguro, idDoCanalSeguro } from '../../../domain/id-canal-seguro';


export interface RequisicaoUppchannel {
  metodo: 'GET' | 'POST' | 'PUT';
  /** Relativo a UPPCHANNEL_API_URL, já com os ids codificados. */
  caminho: string;
  corpo?: Record<string, unknown>;
}

const id = (valor: string): string => encodeURIComponent(valor);

/**
 * Segmento de caminho das requisições de sessão (`/chat/v1/session/{id}/...`). Defesa em profundidade: o gateway e o webhook já validam
 * o `conversa_id` (`idDoCanalSeguro`), mas um id que mudaria o caminho (`.`, `..`, `/`, `\`, controle) nunca chega a virar requisição.
 */
const idDeSessao = (conversaId: string): string => {
  if (!idDoCanalSeguro(conversaId)) throw new Error('Identificador de conversa inválido para o caminho da sessão.');
  return encodeURIComponent(conversaId);
};

const idSchema = z.string().min(1).max(200).refine(idDeCaminhoSeguro, 'id inválido');

// ---------- saída e ações ----------
// Envio de mensagem: CONFIRMADO em 13/12/2026 pelo fluxo n8n em uso (POST /chat/v1/session/{id}/message com
// { text }).

export function requisicaoEnviarMensagem(conversaId: string, texto: string): RequisicaoUppchannel {
  return { metodo: 'POST', caminho: `/chat/v1/session/${idDeSessao(conversaId)}/message`, corpo: { text: texto } };
}

/**
 * Telefone para o caminho da consulta: só dígitos, com o código do país (o evento traz "+55|48999990000", guardado como
 * "+5548999990000", que vira "5548999990000"). A CONFIRMAR: se a API prefere o "+" (aqui: só dígitos). Devolve `null`
 * quando o resultado não parece um telefone (8 a 15 dígitos): nesse caso a API nem é chamada.
 */
export function telefoneParaConsulta(telefone: string | null | undefined): string | null {
  const digitos = (telefone ?? '').replace(/\D/g, '');
  return digitos.length >= 8 && digitos.length <= 15 ? digitos : null;
}

/** Detalhes que a API sabe incluir na consulta de contato (`IncludeDetails`). */
export type DetalheContato = 'Tags' | 'CustomFields' | 'Portfolios';

/**
 * Consulta de contato: CONFIRMADO pela documentação da API (13/12/2026): GET /core/v1/contact/phonenumber/{phone}, com
 * `IncludeDetails=Tags|CustomFields|Portfolios` opcional. `telefone` já vem normalizado (`telefoneParaConsulta`).
 * A CONFIRMAR: como pedir mais de um detalhe (aqui, o parâmetro repetido).
 */
export function requisicaoConsultarContato(telefone: string, detalhes: readonly DetalheContato[] = []): RequisicaoUppchannel {
  const consulta = detalhes.map((d) => `IncludeDetails=${d}`).join('&');
  return { metodo: 'GET', caminho: `/core/v1/contact/phonenumber/${encodeURIComponent(telefone)}${consulta ? `?${consulta}` : ''}` };
}

/**
 * Listagem de equipes: CONFIRMADO pela documentação da API (13/12/2026): GET /core/v2/department. A CONFIRMAR: os
 * parâmetros de página (`PageNumber` e `PageSize`, 1 a 100, vistos em outras listagens da mesma API, não neste endpoint).
 */
export function requisicaoListarEquipes(pagina = 1): RequisicaoUppchannel {
  return { metodo: 'GET', caminho: `/core/v2/department?PageSize=${TAMANHO_PAGINA_EQUIPES}&PageNumber=${pagina}` };
}

/** Caminhos do catálogo (CONFIRMADOS pela documentação, 13/12/2026). A CONFIRMAR: `PageNumber` e `PageSize` nestes endpoints. */
const CAMINHO_CATALOGO: Readonly<Record<RecursoCatalogo, string>> = {
  equipes: '/core/v2/department',
  atendentes: '/core/v1/agent',
  etiquetas: '/core/v1/tag',
  // CRM (14/12/2026): listagem de painéis CONFIRMADA pela documentação (paginada, PageNumber e PageSize de 1 a 100). A CONFIRMAR: o formato da resposta.
  paineis: '/crm/v2/panel',
};

export function requisicaoListarCatalogo(recurso: RecursoCatalogo, pagina = 1): RequisicaoUppchannel {
  return { metodo: 'GET', caminho: `${CAMINHO_CATALOGO[recurso]}?PageSize=${TAMANHO_PAGINA_EQUIPES}&PageNumber=${pagina}` };
}

/**
 * Transferência: CONFIRMADO pela documentação da API (13/12/2026): PUT /chat/v1/session/{id}/transfer com
 * { type: 'DEPARTMENT', newDepartmentId } (equipe) ou { type: 'USER', newUserId } (atendente). O corpo não aceita texto:
 * a despedida é enviada antes, como mensagem comum, pelo gateway de ações (nunca por este adaptador).
 */
export function requisicaoTransferir(conversaId: string, destino: DestinoTransferenciaCanal): RequisicaoUppchannel {
  const corpo = destino.tipo === 'equipe' ? { type: 'DEPARTMENT', newDepartmentId: destino.id } : { type: 'USER', newUserId: destino.id };
  return { metodo: 'PUT', caminho: `/chat/v1/session/${idDeSessao(conversaId)}/transfer`, corpo };
}

/**
 * Conclusão: CONFIRMADO pela documentação da API (13/12/2026): PUT /chat/v1/session/{id}/complete com
 * { reactivateOnNewMessage, stopBotInExecution, csatSurveyRule }, todos opcionais. O corpo não aceita texto: a
 * despedida é enviada antes, como mensagem comum, pelo gateway. Enviamos os valores explícitos (não reativar, não parar o bot em execução).
 */
export function requisicaoConcluir(conversaId: string, csat: RegraCsat): RequisicaoUppchannel {
  return {
    metodo: 'PUT',
    caminho: `/chat/v1/session/${idDeSessao(conversaId)}/complete`,
    corpo: { reactivateOnNewMessage: false, stopBotInExecution: false, csatSurveyRule: csat },
  };
}

/**
 * Atualização de contato: caminho e método CONFIRMADOS (13/12/2026): PUT /core/v1/contact/phonenumber/{phone}. O corpo leva `fields` SÓ com o
 * que muda (`Name`, `Email`, `Annotation`, `Tags`, `CustomFields`; NUNCA `PhoneNumber`) e os valores em `name`, `email`, `annotation`, `tagIds`
 * e `customFields` (chave do campo no canal para o valor). `options.tagsOperation = 'InsertIfNotExists'` é sempre explícito: etiqueta só se
 * acrescenta, nunca substitui. A CONFIRMAR: o nome exato dos campos de valor (`name`, `email`, `annotation`) no corpo. `telefone` já vem normalizado.
 */
export function requisicaoAtualizarContato(telefone: string, alteracoes: AlteracoesContato): RequisicaoUppchannel {
  const fields: string[] = [];
  const corpo: Record<string, unknown> = {};
  if (alteracoes.nome !== undefined) {
    fields.push('Name');
    corpo.name = alteracoes.nome;
  }
  if (alteracoes.email !== undefined) {
    fields.push('Email');
    corpo.email = alteracoes.email;
  }
  if (alteracoes.anotacao !== undefined) {
    fields.push('Annotation');
    corpo.annotation = alteracoes.anotacao;
  }
  if (alteracoes.etiquetaId !== undefined) {
    fields.push('Tags');
    corpo.tagIds = [alteracoes.etiquetaId];
  }
  if (alteracoes.campo !== undefined) {
    fields.push('CustomFields');
    corpo.customFields = { [alteracoes.campo.chave]: alteracoes.campo.valor };
  }
  return {
    metodo: 'PUT',
    caminho: `/core/v1/contact/phonenumber/${encodeURIComponent(telefone)}`,
    corpo: { fields, ...corpo, options: { tagsOperation: 'InsertIfNotExists' } },
  };
}

// ---------- CRM (14/12/2026) ----------
// Caminhos e corpos CONFIRMADOS pela documentação da API informada pelo dono do produto; o FORMATO DAS RESPOSTAS NÃO foi confirmado (lido de
// forma tolerante, "A CONFIRMAR"). Etiquetas NUNCA são enviadas: `options.upsertTagOperation` do card tem padrão ReplaceAll e apagaria as do card.

/** Id de card, de painel ou de etapa em caminho de URL: o mesmo critério de segurança dos demais ids do canal. */
export { idDoCanalSeguro };

/** `POST /crm/v2/panel/card` `{ stepId, title, description, contactIds, sessionId }`. `contactIds` só vai quando o contato é conhecido. */
export function requisicaoCriarCard(p: PedidoCriarCardCanal): RequisicaoUppchannel {
  return {
    metodo: 'POST',
    caminho: '/crm/v2/panel/card',
    corpo: {
      stepId: p.etapaId,
      title: p.titulo,
      description: p.descricao ?? '',
      contactIds: p.contatoId ? [p.contatoId] : [],
      sessionId: p.conversaId,
    },
  };
}

/**
 * `PUT /crm/v3/panel/card/{id}` com `fields` listando só o que muda. Mover = `StepId` + `stepId`. Sem `tagIds` e sem `options` de etiqueta.
 * A CONFIRMAR: o nome exato dos campos de `fields` (StepId, Status, LostReasonId).
 */
export function requisicaoMoverCard(cardId: string, etapaId: string): RequisicaoUppchannel {
  return { metodo: 'PUT', caminho: `/crm/v3/panel/card/${id(cardId)}`, corpo: { fields: ['StepId'], stepId: etapaId } };
}

/** Ganho: `Status` = WON. Perdido: `Status` = LOST e `LostReasonId` com `lostReasonId`. A CONFIRMAR: o nome `LostReasonId` em `fields`. */
export function requisicaoResultadoCard(cardId: string, resultado: ResultadoCardCrm, motivoId: string | null): RequisicaoUppchannel {
  const perdido = resultado === 'perdido';
  return {
    metodo: 'PUT',
    caminho: `/crm/v3/panel/card/${id(cardId)}`,
    corpo: perdido && motivoId ? { fields: ['Status', 'LostReasonId'], status: 'LOST', lostReasonId: motivoId } : { fields: ['Status'], status: perdido ? 'LOST' : 'WON' },
  };
}

/** `POST /crm/v1/panel/card/{cardId}/note` `{ text }`. */
export function requisicaoAnotarCard(cardId: string, texto: string): RequisicaoUppchannel {
  return { metodo: 'POST', caminho: `/crm/v1/panel/card/${id(cardId)}/note`, corpo: { text: texto } };
}

/** `GET /crm/v1/panel/{id}`: o painel com as suas etapas (steps). */
export function requisicaoObterPainel(painelId: string): RequisicaoUppchannel {
  return { metodo: 'GET', caminho: `/crm/v1/panel/${id(painelId)}` };
}

/** `GET /crm/v1/panel/{id}/lost-reason`: os motivos de perda do painel. */
export function requisicaoMotivosDePerda(painelId: string): RequisicaoUppchannel {
  return { metodo: 'GET', caminho: `/crm/v1/panel/${id(painelId)}/lost-reason` };
}

const limpo = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const objeto = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/**
 * A CONFIRMAR: o formato da resposta de `GET /core/v1/contact/phonenumber/{phone}`. Lido de forma tolerante: o contato pode vir
 * na raiz ou dentro de `contact`/`data`/`item`; o nome em `name`; o telefone em `phoneNumber`, `phonenumber` ou `phone`.
 * `tags` (só quando pedidas com `IncludeDetails=Tags`): lista de textos ou de objetos com `name`. Sem nome nem telefone: `null`.
 */
export function lerContato(corpo: unknown, opcoes: { comTags?: boolean } = {}): DadosContato | null {
  const raiz = objeto(corpo);
  if (!raiz) return null;
  const contato = objeto(raiz.contact) ?? objeto(raiz.data) ?? objeto(raiz.item) ?? raiz;
  const nome = limpo(contato.name);
  const telefone = limpo(contato.phoneNumber) ?? limpo(contato.phonenumber) ?? limpo(contato.phone);
  if (!nome && !telefone) return null;
  const dados: DadosContato = { nome: nome ?? '', telefone: telefone ?? '' };
  if (opcoes.comTags && Array.isArray(contato.tags)) {
    dados.tags = contato.tags.map((t) => limpo(t) ?? limpo(objeto(t)?.name)).filter((t): t is string => t !== undefined);
  }
  return dados;
}

// ---------- sessão (leitura do telefone para a tela Conversas da Upp, 16/12/2026) ----------

/**
 * Sessão por id: `GET /chat/v1/session/{id}`, o mesmo prefixo de caminho confirmado para envio, transferência e conclusão. O id da sessão é o
 * `conversaId` do atendimento (`sessionId` do evento real). A CONFIRMAR: o caminho exato de leitura e o formato da resposta.
 */
export function requisicaoObterSessao(conversaId: string): RequisicaoUppchannel {
  return { metodo: 'GET', caminho: `/chat/v1/session/${idDeSessao(conversaId)}` };
}

/**
 * Telefone como texto exibível: só dígitos e um "+" inicial ("+55|48999990000" vira "+5548999990000"). Fora de 8 a 15 dígitos: `null`
 * (não parece telefone).
 */
export function telefoneExibivel(valor: unknown): string | null {
  const bruto = typeof valor === 'string' ? valor.trim() : typeof valor === 'number' && Number.isSafeInteger(valor) ? String(valor) : '';
  const digitos = bruto.replace(/\D/g, '');
  if (digitos.length < 8 || digitos.length > 15) return null;
  return `${bruto.startsWith('+') ? '+' : ''}${digitos}`;
}

const CHAVES_CONTATO_SESSAO = ['contact', 'customer', 'client'] as const;
const CHAVES_TELEFONE_CONTATO = ['phonenumber', 'phoneNumber', 'phone'] as const;
const CHAVES_TELEFONE_PLANAS = ['contactPhonenumber', 'contactPhoneNumber', 'contactPhone'] as const;
const ENVELOPES_SESSAO = ['data', 'item', 'session'] as const;

/**
 * A CONFIRMAR: o formato da resposta de `GET /chat/v1/session/{id}`. Lido de forma tolerante: a sessão na raiz ou em envelope (`data`,
 * `item`, `session`, até dois níveis, como `data.session`); o telefone num objeto de contato (`contact`, `customer` ou `client`, campo
 * `phonenumber`, `phoneNumber` ou `phone`) ou em campo plano (`contactPhonenumber`, `contactPhoneNumber`, `contactPhone`). Devolve só dígitos e
 * "+" (`telefoneExibivel`); formato desconhecido ou sem telefone válido: `null`. Nunca lança.
 */
export function lerTelefoneDaSessao(corpo: unknown): string | null {
  const raiz = objeto(corpo);
  if (!raiz) return null;
  const candidatos: Record<string, unknown>[] = [raiz];
  for (const chave of ENVELOPES_SESSAO) {
    const nivel1 = objeto(raiz[chave]);
    if (!nivel1) continue;
    candidatos.push(nivel1);
    for (const interna of ENVELOPES_SESSAO) {
      const nivel2 = objeto(nivel1[interna]);
      if (nivel2) candidatos.push(nivel2);
    }
  }
  for (const sessao of candidatos) {
    for (const chaveContato of CHAVES_CONTATO_SESSAO) {
      const contato = objeto(sessao[chaveContato]);
      if (!contato) continue;
      for (const campo of CHAVES_TELEFONE_CONTATO) {
        const tel = telefoneExibivel(contato[campo]);
        if (tel) return tel;
      }
    }
    for (const campo of CHAVES_TELEFONE_PLANAS) {
      const tel = telefoneExibivel(sessao[campo]);
      if (tel) return tel;
    }
  }
  return null;
}

/** Tamanho de página pedido (máximo visto em outras listagens da API). */
export const TAMANHO_PAGINA_EQUIPES = 100;

export interface ItemLido {
  id: string;
  nome: string;
}

/** Equipe lida da API: mesmo formato de qualquer item de catálogo. */
export type EquipeLida = ItemLido;

export interface PaginaItens {
  itens: ItemLido[];
  /** A resposta indica com clareza que há outra página. */
  temMais: boolean;
  /** Quantos itens a resposta trazia, válidos ou não (distingue "lista vazia" de "nada reconhecido"). */
  itensRecebidos: number;
}

export interface PaginaEquipes {
  equipes: EquipeLida[];
  temMais: boolean;
  itensRecebidos: number;
}

/**
 * A CONFIRMAR: o formato das respostas de `GET /core/v2/department`, `GET /core/v1/agent` e `GET /core/v1/tag`. Lido de forma tolerante:
 * lista direta ou envelope (`items` ou `data`), com `id` e `name` em cada item (item sem um dos dois é ignorado; `id` numérico vira texto;
 * atendente sem `name` usa `title`/`userName`/`email` como nome de tela; painel de CRM pode trazer `title`). Indício de mais páginas: `hasMorePages === true`, ou `totalPages` maior
 * que a página atual (`pageNumber` do envelope, ou a página pedida). Formato inesperado: `null`.
 */
export function lerPaginaItens(corpo: unknown, paginaPedida = 1): PaginaItens | null {
  const raiz = objeto(corpo);
  const lista: unknown = Array.isArray(corpo) ? corpo : Array.isArray(raiz?.items) ? raiz.items : Array.isArray(raiz?.data) ? raiz.data : null;
  if (!Array.isArray(lista)) return null;
  const itens: ItemLido[] = [];
  for (const item of lista) {
    const o = objeto(item);
    const bruto = o?.id;
    const idItem = typeof bruto === 'string' ? bruto.trim() : typeof bruto === 'number' && Number.isFinite(bruto) ? String(bruto) : '';
    const nome = limpo(o?.name) ?? limpo(o?.title) ?? limpo(o?.userName) ?? limpo(o?.email);
    if (idItem && idItem.length <= 200 && idDeCaminhoSeguro(idItem) && nome) itens.push({ id: idItem, nome: nome.slice(0, 200) });
  }
  const atual = typeof raiz?.pageNumber === 'number' ? raiz.pageNumber : paginaPedida;
  const totalPaginas = typeof raiz?.totalPages === 'number' ? raiz.totalPages : null;
  const indicaFim = raiz?.hasMorePages === false || (totalPaginas !== null && totalPaginas <= atual);
  const indicaMais = raiz?.hasMorePages === true || (totalPaginas !== null && totalPaginas > atual);
  // Segue se a resposta diz que há mais; sem dizer o contrário, também quando a página veio cheia.
  const temMais = indicaMais || (!indicaFim && lista.length >= TAMANHO_PAGINA_EQUIPES);
  return { itens, temMais, itensRecebidos: lista.length };
}

/** Equipes: o mesmo leitor, com o nome de campo que o adaptador de equipes já usava. */
export function lerPaginaEquipes(corpo: unknown, paginaPedida = 1): PaginaEquipes | null {
  const p = lerPaginaItens(corpo, paginaPedida);
  return p ? { equipes: p.itens, temMais: p.temMais, itensRecebidos: p.itensRecebidos } : null;
}

const idLido = (bruto: unknown): string | null => {
  const t = typeof bruto === 'string' ? bruto.trim() : typeof bruto === 'number' && Number.isFinite(bruto) ? String(bruto) : '';
  return t && idDoCanalSeguro(t) ? t : null;
};

/** Item com `id` e `name`/`title` (id numérico vira texto); item sem um dos dois é ignorado. */
function lerItemIdNome(item: unknown): ItemLido | null {
  const o = objeto(item);
  const idItem = idLido(o?.id);
  const nome = limpo(o?.name) ?? limpo(o?.title);
  return idItem && nome ? { id: idItem, nome: nome.slice(0, 200) } : null;
}

/** A CONFIRMAR: lista direta ou envelope (`items`, `data` ou a chave dada). Formato inesperado: `null`. */
function listaDeItens(corpo: unknown, chaveExtra?: string): unknown[] | null {
  if (Array.isArray(corpo)) return corpo;
  const raiz = objeto(corpo);
  for (const chave of ['items', 'data', ...(chaveExtra ? [chaveExtra] : [])]) if (Array.isArray(raiz?.[chave])) return raiz![chave] as unknown[];
  return null;
}

/**
 * A CONFIRMAR: id do card criado em `POST /crm/v2/panel/card`. Lido na raiz ou dentro de `data`/`item`/`card`, como `id` (texto ou número).
 * Sem id legível: `null` (o card pode ter sido criado, mas não dá para vinculá-lo).
 */
export function lerIdDoCard(corpo: unknown): string | null {
  const raiz = objeto(corpo);
  if (!raiz) return null;
  const alvo = objeto(raiz.data) ?? objeto(raiz.item) ?? objeto(raiz.card) ?? raiz;
  return idLido(alvo.id);
}

/**
 * A CONFIRMAR: o formato de `GET /crm/v1/panel/{id}`. O painel pode vir na raiz ou em `data`/`item`/`panel`, com `id`, `name` (ou `title`) e as etapas
 * em `steps` (cada uma com `id` e `name`/`title`). Sem a lista `steps` ou sem nome: `null`. Etapa sem id ou nome é ignorada.
 */
export function lerPainel(corpo: unknown, idPedido: string): Omit<PainelCanal, 'motivosPerda'> | null {
  const raiz = objeto(corpo);
  if (!raiz) return null;
  const painel = objeto(raiz.panel) ?? objeto(raiz.data) ?? objeto(raiz.item) ?? raiz;
  const nome = limpo(painel.name) ?? limpo(painel.title);
  const passos = Array.isArray(painel.steps) ? painel.steps : Array.isArray(raiz.steps) ? raiz.steps : null;
  if (!nome || !passos) return null;
  const etapas = passos.map(lerItemIdNome).filter((e): e is ItemLido => e !== null);
  if (passos.length > 0 && etapas.length === 0) return null;
  return { id: idLido(painel.id) ?? idPedido, nome: nome.slice(0, 200), etapas };
}

/** A CONFIRMAR: o formato de `GET /crm/v1/panel/{id}/lost-reason`: lista direta ou envelope (`items`, `data`, `lostReasons`), cada motivo com `id` e `name`/`title`. */
export function lerMotivosDePerda(corpo: unknown): ItemLido[] | null {
  const lista = listaDeItens(corpo, 'lostReasons');
  if (!lista) return null;
  const itens = lista.map(lerItemIdNome).filter((i): i is ItemLido => i !== null);
  if (lista.length > 0 && itens.length === 0) return null;
  return itens;
}

// ---------- entrada ----------
// Dois formatos aceitos:
//  (1) REAL, confirmado em 13/12/2026 com um evento enviado pelo Uppchannel (passo de webhook do fluxo de atendimento):
//      sessionId, channel{id,key,platform}, contact{id,name,phonenumber "+55|48999990000"}, lastMessage{id,createdAt,type,text}.
//  (2) o formato suposto antes dessa confirmação (session.contact + message), mantido para não quebrar quem já o usa.

const textoOpcional = (max: number) => z.string().max(max).nullable().optional();

const eventoRealSchema = z.object({
  sessionId: idSchema,
  channel: z.object({ id: z.string().min(1).max(200) }).nullable().optional(),
  contact: z.object({ id: idSchema, name: textoOpcional(200), phonenumber: textoOpcional(40) }),
  lastMessage: z.object({
    id: idSchema,
    createdAt: z.union([z.string(), z.number()]).nullable().optional(),
    type: textoOpcional(40),
    text: textoOpcional(10_000),
  }),
  // O Uppchannel junta as mensagens que o contato mandou em sequência antes de disparar o webhook: o texto
  // completo vem aqui, e `lastMessage.text` traz só a última (confirmado no fluxo n8n em uso, 13/12/2026).
  lastMessagesAggregated: z.object({ text: textoOpcional(20_000) }).nullable().optional(),
});

/** "+55|48999990000" -> "+5548999990000": o Uppchannel separa o código do país com "|". */
const limparTelefone = (v: string): string => v.replace(/\|/g, '').trim();

const eventoUppchannelSchema = z.object({
  timestamp: z.union([z.string(), z.number()]).optional(),
  channelId: z.string().min(1).max(200).nullable().optional(),
  session: z.object({
    id: idSchema,
    contact: z.object({ id: idSchema, name: z.string().max(200).optional(), phone: z.string().max(40).optional() }),
  }),
  message: z.object({
    id: idSchema,
    text: z.string().max(10_000).optional(),
    type: z.string().max(40).optional(),
  }),
});

function tipoDaMensagem(tipo: string | undefined): TipoMensagem {
  const t = (tipo ?? 'text').toLowerCase();
  if (t === 'text' || t === 'texto') return 'texto';
  if (t === 'audio' || t === 'voice') return 'audio';
  return 'outro';
}

function lerData(valor: string | number | undefined): Date | null {
  if (valor === undefined) return null;
  const d = new Date(typeof valor === 'number' ? (valor < 1e12 ? valor * 1000 : valor) : valor);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Instante do evento, para a janela anti-replay. `null` se o payload não traz (janela não aplicável). */
export function instanteDoEvento(payload: unknown): Date | null {
  // Formato real: sem janela. O evento não traz o instante do DISPARO, só o da última mensagem da conversa, e o
  // Uppchannel dispara o webhook também para mensagens antigas (reenvio, teste do fluxo, evento de inatividade):
  // a janela recusava eventos legítimos com 401. Sem assinatura, a data é controlada por quem envia e não protege
  // contra repetição; quem evita processar duas vezes é a idempotência por id da mensagem.
  if (eventoRealSchema.safeParse(payload).success) return null;
  const r = eventoUppchannelSchema.safeParse(payload);
  return r.success ? lerData(r.data.timestamp) : null;
}

function normalizarEventoReal(e: z.infer<typeof eventoRealSchema>, agora: Date): MensagemEntrante {
  const contato: MensagemEntrante['contato'] = { id: e.contact.id, nome: e.contact.name ?? '' };
  const telefone = e.contact.phonenumber ? limparTelefone(e.contact.phonenumber) : '';
  if (telefone) contato.telefone = telefone;
  return {
    canalRef: e.channel?.id ?? null,
    conversaId: e.sessionId,
    contato,
    mensagem: { id: e.lastMessage.id, texto: e.lastMessagesAggregated?.text || e.lastMessage.text || '', tipo: tipoDaMensagem(e.lastMessage.type ?? undefined) },
    recebidoEm: lerData(e.lastMessage.createdAt ?? undefined) ?? agora,
  };
}

export function normalizarEventoUppchannel(payload: unknown, agora: Date = new Date()): MensagemEntrante {
  const real = eventoRealSchema.safeParse(payload);
  if (real.success) return normalizarEventoReal(real.data, agora);
  const r = eventoUppchannelSchema.safeParse(payload);
  if (!r.success) throw new ErroPayloadInvalido();
  const e = r.data;
  const contato: MensagemEntrante['contato'] = { id: e.session.contact.id, nome: e.session.contact.name ?? '' };
  if (e.session.contact.phone) contato.telefone = e.session.contact.phone;
  return {
    canalRef: e.channelId ?? null,
    conversaId: e.session.id,
    contato,
    mensagem: { id: e.message.id, texto: e.message.text ?? '', tipo: tipoDaMensagem(e.message.type) },
    recebidoEm: lerData(e.timestamp) ?? agora,
  };
}

// ---------- atendimentos (números do atendimento) ----------
// Sondagem de 21/12/2026 (docs/especificacoes/gestores-leitura-dos-numeros.md, seção 10): rota v2, página de no máximo 100 (acima disso a API
// responde 500), ordem de criação crescente. Filtro com nome errado é ignorado EM SILÊNCIO: por isso `atendimentoForaDoFiltro` confere cada item.

export const TAMANHO_PAGINA_ATENDIMENTOS = 100;

export function requisicaoListarAtendimentos(filtro: FiltroAtendimentos, pagina: number): RequisicaoUppchannel {
  const q = new URLSearchParams({ PageSize: String(TAMANHO_PAGINA_ATENDIMENTOS), PageNumber: String(pagina) });
  if (filtro.status) q.set('Status', filtro.status);
  if (filtro.criadoDe) q.set('CreatedAt.After', filtro.criadoDe.toISOString());
  if (filtro.criadoAte) q.set('CreatedAt.Before', filtro.criadoAte.toISOString());
  return { metodo: 'GET', caminho: `/chat/v2/session?${q.toString()}` };
}

/** Data ISO em UTC, com 0 a 9 dígitos de fração (a API manda de 1 a 6). Sem fuso escrito vale UTC. Outra coisa: `null`. */
function dataDaApi(v: unknown): Date | null {
  const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})?$/.exec(v.trim()) : null;
  if (!m) return null;
  const data = new Date(`${m[1]}.${(m[2] ?? '').padEnd(3, '0').slice(0, 3)}${m[3] ?? 'Z'}`);
  return Number.isNaN(data.getTime()) ? null : data;
}

/** Só os campos que viram número. O resto do item (contato, prévia, última mensagem) não sai daqui. */
function lerAtendimento(item: unknown): AtendimentoCanal | null {
  const o = objeto(item);
  const idItem = idLido(o?.id);
  const status = limpo(o?.status);
  const criadoEm = dataDaApi(o?.createdAt);
  if (!o || !idItem || !status || !criadoEm) return null;
  return {
    id: idItem,
    status,
    tipo: limpo(o.type) ?? null,
    origem: limpo(o.origin) ?? null,
    equipeId: idLido(o.departmentId),
    atendenteId: idLido(o.userId),
    canalId: idLido(o.channelId),
    comRobo: idLido(o.botId) !== null,
    criadoEm,
    inicioEm: dataDaApi(o.startAt),
    fimEm: dataDaApi(o.endAt),
    primeiraRespostaEm: dataDaApi(o.firstResponseAt),
    ultimaInteracaoEm: dataDaApi(o.lastInteractionDate) ?? dataDaApi(o.updatedAt),
    naoLidas: typeof o.unreadCount === 'number' && o.unreadCount > 0 ? Math.trunc(o.unreadCount) : 0,
  };
}

/** Uma página de atendimentos. Item sem id, status ou data de criação invalida a página: contar por baixo em silêncio seria pior. */
export function lerPaginaAtendimentos(corpo: unknown): { itens: AtendimentoCanal[]; temMais: boolean } | null {
  const lista = listaDeItens(corpo);
  if (!lista) return null;
  const itens = lista.map(lerAtendimento);
  if (itens.some((i) => i === null)) return null;
  const raiz = objeto(corpo);
  const pagina = typeof raiz?.pageNumber === 'number' ? raiz.pageNumber : null;
  const total = typeof raiz?.totalPages === 'number' ? raiz.totalPages : null;
  const dito = typeof raiz?.hasMorePages === 'boolean' ? raiz.hasMorePages : pagina !== null && total !== null ? pagina < total : null;
  return { itens: itens as AtendimentoCanal[], temMais: lista.length > 0 && (dito ?? lista.length >= TAMANHO_PAGINA_ATENDIMENTOS) };
}

const CAMINHO_NOMES = { atendentes: '/core/v1/agent', canais: '/chat/v1/channel' } as const;
export const requisicaoNomes = (recurso: keyof typeof CAMINHO_NOMES): RequisicaoUppchannel => ({ metodo: 'GET', caminho: CAMINHO_NOMES[recurso] });

/** Nome de canal ainda sem o aceite do João [PROPOSTA]. O número do canal não é usado no lugar. */
const CANAL_SEM_NOME = 'canal sem nome';
/** CONFIRMADO na sondagem de 21/12: as duas rotas devolvem lista sem paginação. */
export function lerNomes(corpo: unknown, recurso: keyof typeof CAMINHO_NOMES): ItemLido[] | null {
  const lista = listaDeItens(corpo);
  if (!lista) return null;
  return lista.flatMap((item) => {
    const o = objeto(item);
    const [idItem, nome] = recurso === 'atendentes' ? [idLido(o?.userId), limpo(o?.name) ?? limpo(o?.shortName)] : [idLido(o?.id), limpo(objeto(o?.identity)?.displayName) ?? CANAL_SEM_NOME];
    return idItem && nome ? [{ id: idItem, nome: nome.slice(0, 200) }] : [];
  });
}

export function atendimentoForaDoFiltro(a: AtendimentoCanal, f: FiltroAtendimentos): boolean {
  return (f.status !== undefined && a.status !== f.status) || (f.criadoDe !== undefined && a.criadoEm < f.criadoDe) || (f.criadoAte !== undefined && a.criadoEm > f.criadoAte);
}
