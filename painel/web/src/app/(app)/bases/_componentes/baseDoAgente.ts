import type { BasesApi, ResumoBase, TipoBase } from '../../../_api/bases';

/**
 * A base que o editor cria para um agente sem base (DEV-363, E3.1). "Adicionar conteúdo" cria a base antes de ter o que guardar, e base sem conteúdo
 * não pode ser vinculada: até o primeiro item ficar pronto, é a descrição que diz de qual agente ela é. PROPOSTA (texto da descrição).
 */
const descricaoDaBase = (nomeDoAgente: string) => `Criada pelo editor do agente ${nomeDoAgente} para guardar o conteúdo dos cards.`.slice(0, 500);

const chave = (agenteId: string) => `personalizador.base-esperando.${agenteId}`;
/** A base que este navegador viu esperando conteúdo para o agente. Vale também se o agente mudou de nome depois. */
function baseEsperando(agenteId: string): string | null {
  try {
    return window.localStorage.getItem(chave(agenteId));
  } catch {
    return null;
  }
}

export interface AgenteDosCards {
  id: string;
  nome: string;
}

export const ehBaseDoAgente = (base: Pick<ResumoBase, 'id' | 'arquivada' | 'descricao'>, agente: AgenteDosCards) =>
  !base.arquivada && (base.descricao === descricaoDaBase(agente.nome) || base.id === baseEsperando(agente.id));

export interface BaseParaCards {
  id: string;
  nome: string;
  itensProntos: number;
  /** Criada agora, e não reaproveitada: só esta pode ser arquivada quando o que vem depois falha. */
  nova: boolean;
}

/** Reaproveita a base que já espera conteúdo para este agente ou cria outra. */
export async function obterBaseDoAgente(api: BasesApi, p: { agente: AgenteDosCards; nomeDaEmpresa: () => Promise<string>; tipo: TipoBase }): Promise<BaseParaCards> {
  const existente = (await api.listar({})).find((b) => ehBaseDoAgente(b, p.agente));
  if (existente) return { id: existente.id, nome: existente.nome, itensProntos: existente.itensProntos, nova: false };
  const nome = `Informações de ${await p.nomeDaEmpresa()}`.slice(0, 120);
  const criada = await api.criar({ nome, descricao: descricaoDaBase(p.agente.nome), tipo: p.tipo });
  return { id: criada.id, nome, itensProntos: 0, nova: true };
}

/**
 * Chegou a hora de vincular a base que esperava conteúdo? Só responde sim para a base que este navegador viu sem nenhum item pronto: a que a
 * pessoa removeu do agente de propósito não volta sozinha.
 */
export function baseFicouPronta(agenteId: string, base: { id: string; itensProntos: number }, vinculada: boolean): boolean {
  try {
    if (vinculada) {
      if (window.localStorage.getItem(chave(agenteId)) === base.id) window.localStorage.removeItem(chave(agenteId));
      return false;
    }
    if (base.itensProntos === 0) {
      window.localStorage.setItem(chave(agenteId), base.id);
      return false;
    }
    return baseEsperando(agenteId) === base.id;
  } catch {
    // Navegador sem armazenamento: a base entra pelo botão "Adicionar conteúdo" ou pela lista "Adicionar uma base".
    return false;
  }
}
