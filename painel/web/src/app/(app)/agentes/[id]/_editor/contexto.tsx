'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { ProdutosNaBase } from '../../../../_api/produtos-na-base';
import type { CardBaseAgente, ConfigAgente, DetalheAgente, EstimativaConsumo, IdEtapa, PerguntaObjetivo, ProvedorDisponivel, RespostasObjetivo, TomCatalogo, Validacao, VinculoBase } from '../../../../_api/agentes';

export type Nivel = 'oculto' | 'leitura' | 'edicao';

export interface ApoioCarregado<T> {
  dados: T | null;
  carregando: boolean;
  erro: boolean;
  recarregar: () => void;
}

export interface ContextoEditor {
  agente: DetalheAgente;
  config: ConfigAgente;
  alterar: (campo: string, valor: unknown, opcoes?: { imediato?: boolean; enviar?: unknown }) => void;
  alterarVarios: (campos: Record<string, unknown>, opcoes?: { imediato?: boolean }) => void;
  /** Respostas às perguntas do objetivo: a que não vale fica na tela, com o erro, e não impede salvar as outras. */
  alterarRespostas: (perguntas: readonly PerguntaObjetivo[], respostas: RespostasObjetivo, imediato: boolean, linkAberto?: string) => void;
  /** O link que a pessoa estava digitando está pronto para ser gravado. */
  confirmarLinks: () => void;
  errosCampo: Record<string, string>;
  /** Quem nao pode editar o agente (arquivado) ve tudo em leitura. */
  podeEditar: boolean;
  /** Motivo da leitura: 'papel' (arquivado) ou 'upp' (perfil). */
  nivel: (campo: string) => Nivel;
  limite: (campo: string) => number | undefined;
  /** Pendencia de opcao indisponivel marcada no campo (spec 3.1). */
  pendenciaDoCampo: (campo: string) => string | undefined;
  provedores: ApoioCarregado<ProvedorDisponivel[]>;
  validacao: Validacao | null;
  /** Estimativa de consumo por mensagem (só leitura, a API conta). `dados` nulo = indisponível. */
  consumo: { dados: EstimativaConsumo | null; carregando: boolean; recarregando: boolean; recarregar: () => void };
  /** Regras de conduta do catalogo da API, na ordem de exibicao. */
  catalogoConduta: Array<{ id: string; texto: string }>;
  /** Os 6 tons da API, com exemplo e sugestoes de saudacao e encerramento (TOM-4). */
  catalogoTons: TomCatalogo[];
  /** Nome, descricao e tipo das habilidades do perfil (vem de GET /profiles). */
  catalogoHabilidades: Record<string, { nome: string; descricao: string; tipo: string }>;
  conhecimento: { permissao: 'leitura' | 'edicao'; vinculos: VinculoBase[]; cards?: CardBaseAgente[] } | null;
  /** Onde ficam os produtos e serviços da empresa (DEV-363). `null` = não foi possível ler: a tela segue como no cadastro, e a API recusa o que não pode. */
  produtosNaBase: ProdutosNaBase | null;
  /** Grava a lista completa de vinculos de base (mesma fila do autosalvamento). */
  salvarVinculos: (vinculos: Array<{ baseId: string; revisaoId?: string }>) => Promise<void>;
  /**
   * QA de 21/12, achado 6: o erro de pergunta obrigatória sem resposta só aparece depois que a pessoa tenta avançar e a etapa trava
   * (na criação). Em agente já publicado não há trava de avanço: o erro aparece direto.
   */
  mostrarObrigatorias: boolean;
  /** Dias (0 a 6) em que o servidor juntou faixas do horário da equipe no último salvamento. */
  diasComFaixasJuntadas: number[];
  /** Leva o editor a outra etapa (mesma navegacao do menu de etapas). */
  irParaEtapa: (id: string) => void;
  /** O nome que o agente usa para a empresa: o fantasia da versão publicada (sem ela, o do rascunho) ou, em branco, o da conta. */
  nomeDaEmpresa: string;
  /** Na criação, as etapas abrem em ordem: a etapa já pode ser aberta? A mesma trava do menu de etapas. */
  etapaLiberada: (id: IdEtapa) => boolean;
  /** Busca o agente de novo (cards e vínculos), sem mexer no rascunho. */
  recarregarAgente: () => void;
}

const Contexto = createContext<ContextoEditor | null>(null);

export function ProvedorEditor({ valor, children }: { valor: ContextoEditor; children: ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useEditor(): ContextoEditor {
  const c = useContext(Contexto);
  if (!c) throw new Error('useEditor precisa de <ProvedorEditor> acima na arvore.');
  return c;
}
