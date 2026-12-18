import {
  HABILIDADE_ALTERAR_CARD,
  HABILIDADE_ATUALIZAR_CONTATO,
  HABILIDADE_CRIAR_CARD,
  HABILIDADE_RESULTADO_CARD,
  HABILIDADE_TRANSFERIR_ATENDENTE,
  HABILIDADE_TRANSFERIR_EQUIPE,
  configAcoesDe,
  lerConfigAlterarCard,
  lerConfigAtualizarContato,
  lerConfigCriarCard,
  lerConfigResultadoCard,
  lerConfigTransferirPara,
} from '../../../../compartilhado/domain/config-acoes';
import { habilidadesAtivas } from '../config-agente';

// Conferência (item 3.2 das pendências de decisão): os ids configurados nas habilidades (equipes, atendentes, etiquetas, painel, etapas e
// motivos de perda) ainda existem no Uppchannel? Lógica pura: quem fala com o canal é o leitor recebido. Destino que sumiu bloqueia; canal
// que não respondeu NUNCA bloqueia (vira aviso "não foi possível conferir"). Só habilidades ATIVAS e com configuração no formato certo
// são conferidas (formato errado já é pendência própria). Sem habilidade configurada, nada é lido.

export interface ItemRef {
  id: string;
  nome: string;
}

/** Leitor do canal. Cada método LANÇA quando o canal está fora do ar, sem token, estourou o tempo ou respondeu em formato inesperado. */
export interface LeitorDestinosCanal {
  listar(recurso: 'equipes' | 'atendentes' | 'etiquetas' | 'paineis'): Promise<ItemRef[]>;
  painel(painelId: string): Promise<{ etapas: ItemRef[]; motivosPerda: ItemRef[] }>;
}

export interface PendenciaDestino {
  /** Habilidade a que o item pertence (vira a `referencia` da pendência e decide a visibilidade para o cliente). */
  habilidade: string;
  codigo: string;
  mensagem: string;
  bloqueante: boolean;
}

export const CODIGO_DESTINOS_NAO_CONFERIDOS = 'DESTINOS_NAO_CONFERIDOS';
/** Teto de painéis lidos por conferência (cada um custa duas chamadas ao canal). Acima disso, o que não for achado vira aviso. */
export const MAX_PAINEIS_CONFERIDOS = 8;

const TITULO: Record<string, string> = {
  [HABILIDADE_TRANSFERIR_EQUIPE]: 'Transferir para equipe',
  [HABILIDADE_TRANSFERIR_ATENDENTE]: 'Transferir para atendente',
  [HABILIDADE_ATUALIZAR_CONTATO]: 'Atualizar contato',
  [HABILIDADE_CRIAR_CARD]: 'Criar card no CRM',
  [HABILIDADE_ALTERAR_CARD]: 'Mover card no CRM',
  [HABILIDADE_RESULTADO_CARD]: 'Marcar resultado do card',
};

type Recurso = 'equipes' | 'atendentes' | 'etiquetas' | 'paineis';
type TipoItem = 'equipe' | 'atendente' | 'etiqueta' | 'painel' | 'etapa' | 'motivo';

const ROTULO: Record<TipoItem, { singular: string; plural: string; codigo: string; sufixo: string; sufixoPlural: string }> = {
  equipe: { singular: 'a equipe', plural: 'as equipes', codigo: 'DESTINO_EQUIPE_INEXISTENTE', sufixo: 'Remova-a ou escolha outra.', sufixoPlural: 'Remova-as ou escolha outras.' },
  atendente: { singular: 'o atendente', plural: 'os atendentes', codigo: 'DESTINO_ATENDENTE_INEXISTENTE', sufixo: 'Remova-o ou escolha outro.', sufixoPlural: 'Remova-os ou escolha outros.' },
  etiqueta: { singular: 'a etiqueta', plural: 'as etiquetas', codigo: 'ETIQUETA_INEXISTENTE', sufixo: 'Remova-a ou escolha outra.', sufixoPlural: 'Remova-as ou escolha outras.' },
  painel: { singular: 'o painel', plural: 'os painéis', codigo: 'PAINEL_CRM_INEXISTENTE', sufixo: 'Escolha outro painel.', sufixoPlural: 'Escolha outro painel.' },
  etapa: { singular: 'a etapa', plural: 'as etapas', codigo: 'ETAPA_CRM_INEXISTENTE', sufixo: 'Remova-a ou escolha outra.', sufixoPlural: 'Remova-as ou escolha outras.' },
  motivo: { singular: 'o motivo de perda', plural: 'os motivos de perda', codigo: 'MOTIVO_PERDA_INEXISTENTE', sufixo: 'Remova-o ou escolha outro.', sufixoPlural: 'Remova-os ou escolha outros.' },
};

interface Referencia {
  habilidade: string;
  tipo: TipoItem;
  id: string;
  nome: string;
  /** Etapas e motivos conferidos só no painel da própria habilidade (criar card). Ausente: vale qualquer painel lido. */
  painelId?: string;
}

const itensDe = (v: unknown): Array<{ id: string; nome: string }> => (Array.isArray(v) ? v.filter((x): x is { id: string; nome: string } => typeof x?.id === 'string') : []);

/** O que a configuração das habilidades ATIVAS aponta no canal. Sem nada configurado: lista vazia. */
export function coletarReferencias(config: unknown): Referencia[] {
  const ativas = (config as { habilidades?: { ativas?: unknown } } | null)?.habilidades?.ativas;
  if (!Array.isArray(ativas)) return [];
  const acoes = configAcoesDe(config);
  const refs: Referencia[] = [];
  const add = (habilidade: string, tipo: TipoItem, itens: Array<{ id: string; nome: string }>, painelId?: string) => {
    for (const i of itens) refs.push({ habilidade, tipo, id: i.id, nome: i.nome, ...(painelId ? { painelId } : {}) });
  };
  for (const chave of habilidadesAtivas(ativas.filter((a): a is string => typeof a === 'string'))) {
    const valor = acoes[chave];
    if (!valor) continue;
    if (chave === HABILIDADE_TRANSFERIR_EQUIPE || chave === HABILIDADE_TRANSFERIR_ATENDENTE) {
      const c = lerConfigTransferirPara(valor);
      if (c) add(chave, chave === HABILIDADE_TRANSFERIR_EQUIPE ? 'equipe' : 'atendente', itensDe(c.destinos));
    } else if (chave === HABILIDADE_ATUALIZAR_CONTATO) {
      const c = lerConfigAtualizarContato(valor);
      if (c) add(chave, 'etiqueta', itensDe(c.etiquetas));
    } else if (chave === HABILIDADE_CRIAR_CARD) {
      const c = lerConfigCriarCard(valor);
      if (c?.painel) {
        add(chave, 'painel', [c.painel]);
        add(chave, 'etapa', itensDe(c.etapas), c.painel.id);
      }
    } else if (chave === HABILIDADE_ALTERAR_CARD) {
      const c = lerConfigAlterarCard(valor);
      if (c) add(chave, 'etapa', itensDe(c.etapas));
    } else if (chave === HABILIDADE_RESULTADO_CARD) {
      const c = lerConfigResultadoCard(valor);
      if (c) add(chave, 'motivo', itensDe(c.motivos));
    }
  }
  return refs;
}

const aspas = (nomes: string[]): string => {
  const q = nomes.map((n) => `"${n}"`);
  return q.length <= 1 ? (q[0] ?? '') : `${q.slice(0, -1).join(', ')} e ${q[q.length - 1]}`;
};

/**
 * Confere os ids da configuração no canal com o mínimo de chamadas: uma lista por tipo usado e, só quando há etapa ou motivo de perda,
 * o detalhe dos painéis necessários (o do "Criar card" e, se mover card ou resultado usam etapa/motivo sem painel próprio, os demais, até
 * `MAX_PAINEIS_CONFERIDOS`). Nunca lança: falha do leitor vira aviso.
 */
export async function conferirDestinos(config: unknown, leitor: LeitorDestinosCanal): Promise<PendenciaDestino[]> {
  const refs = coletarReferencias(config);
  if (refs.length === 0) return [];

  const saida: PendenciaDestino[] = [];
  const naoConferido = (habilidade: string, tipos: TipoItem[]) => {
    const nomes = [...new Set(tipos.map((t) => ROTULO[t].plural))];
    const o = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];
    saida.push({
      habilidade,
      codigo: CODIGO_DESTINOS_NAO_CONFERIDOS,
      bloqueante: false,
      mensagem: `Não foi possível conferir no Uppchannel ${o} da habilidade "${TITULO[habilidade] ?? habilidade}" agora. Isso não impede a publicação; confira depois.`,
    });
  };

  // 1) Uma lista por recurso usado, em paralelo.
  const recursosDe = (t: TipoItem): Recurso | null => (t === 'equipe' ? 'equipes' : t === 'atendente' ? 'atendentes' : t === 'etiqueta' ? 'etiquetas' : null);
  const precisaPaineis = refs.some((r) => r.tipo === 'painel' || ((r.tipo === 'etapa' || r.tipo === 'motivo') && !r.painelId));
  const recursos = new Set<Recurso>(refs.map((r) => recursosDe(r.tipo)).filter((r): r is Recurso => r !== null));
  if (precisaPaineis) recursos.add('paineis');
  const listas = new Map<Recurso, ItemRef[] | null>();
  await Promise.all(
    [...recursos].map(async (rec) => {
      try {
        const l = await leitor.listar(rec);
        listas.set(rec, Array.isArray(l) ? l : null);
      } catch {
        listas.set(rec, null);
      }
    }),
  );

  // 2) Detalhe dos painéis, só se há etapa ou motivo.
  const detalhes = new Map<string, { etapas: ItemRef[]; motivosPerda: ItemRef[] } | null>();
  const precisaDetalhe = refs.some((r) => r.tipo === 'etapa' || r.tipo === 'motivo');
  let painelCompleto = true; // a união dos painéis lidos cobre todos os painéis possíveis?
  if (precisaDetalhe) {
    const listaPaineis = listas.get('paineis') ?? null;
    const painelDaCriacao = refs.find((r) => r.tipo === 'painel')?.id;
    const alvos = new Set<string>();
    if (painelDaCriacao && (listaPaineis === null || listaPaineis.some((p) => p.id === painelDaCriacao))) alvos.add(painelDaCriacao);
    const livres = refs.some((r) => (r.tipo === 'etapa' || r.tipo === 'motivo') && !r.painelId);
    if (livres) {
      if (listaPaineis === null) painelCompleto = false;
      else {
        for (const p of listaPaineis) if (alvos.size < MAX_PAINEIS_CONFERIDOS) alvos.add(p.id);
        if (listaPaineis.some((p) => !alvos.has(p.id))) painelCompleto = false;
      }
    }
    await Promise.all(
      [...alvos].map(async (id) => {
        try {
          const d = await leitor.painel(id);
          detalhes.set(id, d && Array.isArray(d.etapas) && Array.isArray(d.motivosPerda) ? d : null);
        } catch {
          detalhes.set(id, null);
        }
      }),
    );
    if ([...detalhes.values()].some((d) => d === null)) painelCompleto = false;
  }

  // 3) Compara, agrupando por habilidade e tipo.
  const ausentes = new Map<string, { habilidade: string; tipo: TipoItem; nomes: string[] }>();
  const duvidosos = new Map<string, TipoItem[]>();
  const duvida = (habilidade: string, tipo: TipoItem) => duvidosos.set(habilidade, [...(duvidosos.get(habilidade) ?? []), tipo]);
  const ausente = (r: Referencia) => {
    const k = `${r.habilidade}|${r.tipo}`;
    const g = ausentes.get(k) ?? { habilidade: r.habilidade, tipo: r.tipo, nomes: [] };
    if (!g.nomes.includes(r.nome)) g.nomes.push(r.nome);
    ausentes.set(k, g);
  };
  const idsDe = (itens: ItemRef[]) => new Set(itens.map((i) => String(i.id)));
  const uniao = (campo: 'etapas' | 'motivosPerda'): Set<string> => {
    const s = new Set<string>();
    for (const d of detalhes.values()) if (d) for (const i of d[campo]) s.add(String(i.id));
    return s;
  };
  const painelPresente = new Set((listas.get('paineis') ?? []).map((p) => String(p.id)));

  for (const r of refs) {
    const rec = recursosDe(r.tipo);
    if (rec) {
      const l = listas.get(rec);
      if (!l) duvida(r.habilidade, r.tipo);
      else if (!idsDe(l).has(r.id)) ausente(r);
      continue;
    }
    if (r.tipo === 'painel') {
      const l = listas.get('paineis');
      if (!l) duvida(r.habilidade, 'painel');
      else if (!painelPresente.has(r.id)) ausente(r);
      continue;
    }
    // Etapa e motivo de perda.
    if (r.painelId) {
      const l = listas.get('paineis');
      if (l && !painelPresente.has(r.painelId)) continue; // o painel sumiu: já é pendência; as etapas dele não se conferem
      const d = detalhes.get(r.painelId);
      if (!d) duvida(r.habilidade, r.tipo);
      else if (!idsDe(d.etapas).has(r.id)) ausente(r);
      continue;
    }
    const achou = (r.tipo === 'etapa' ? uniao('etapas') : uniao('motivosPerda')).has(r.id);
    if (achou) continue;
    if (painelCompleto) ausente(r);
    else duvida(r.habilidade, r.tipo);
  }

  for (const g of ausentes.values()) {
    const rot = ROTULO[g.tipo];
    const plural = g.nomes.length > 1;
    saida.push({
      habilidade: g.habilidade,
      codigo: rot.codigo,
      bloqueante: true,
      mensagem: `Na habilidade "${TITULO[g.habilidade] ?? g.habilidade}", ${plural ? rot.plural : rot.singular} ${aspas(g.nomes)} ${plural ? 'não existem mais' : 'não existe mais'} no Uppchannel. ${plural ? rot.sufixoPlural : rot.sufixo}`,
    });
  }
  for (const [habilidade, tipos] of duvidosos) naoConferido(habilidade, tipos);
  return saida;
}
