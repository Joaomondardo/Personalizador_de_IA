import type { ConfigAgente } from '../config-agente';

// E1.4 (DEV-361): pendências dos campos obrigatórios do agente do catálogo. A lista vem do perfil (`obrigatorios`, E1.1, ids da C2) e
// a pendência sai no formato `PendenciaPublicacao` com o campo `bloqueia` (contrato C3). Função pura.
//
// Este arquivo é só o mecanismo. Os campos com regra e texto próprios ficam com quem é dono deles (João, 18/12):
// saudação (SAU-3), horário (HOR-3) e dados da empresa (EMP-5). Cada um entra em `REGRA_DO_OBRIGATORIO` com o próprio código e texto,
// ou como 'propria' quando outra verificação da validação já cuida dele.

/** O que a pendência impede (C3). Um aviso, que não impede nada, fica sem o campo. */
export type Bloqueio = 'publicacao' | 'teste_e_publicacao';

export interface RegraObrigatorio {
  codigo: string;
  mensagem: string;
  bloqueia: Bloqueio;
}

/**
 * Regra de cada id obrigatório:
 * - ausente: vale a regra genérica (`CAMPO_OBRIGATORIO`, bloqueia só a publicação, texto com o rótulo do campo);
 * - 'propria': outra verificação já cobre o campo, e este mecanismo não repete a pendência;
 * - um objeto: código, texto e bloqueio próprios.
 */
export const REGRA_DO_OBRIGATORIO: Readonly<Record<string, RegraObrigatorio | 'propria'>> = {
  // Já cobertos pela validação de sempre (`validacao-publicacao.ts`) ou pelas pendências de opção do avaliador.
  'identidade.nome': 'propria',
  'ia.provedorId': 'propria',
  'ia.modelo': 'propria',
  'formatacao.modelo': 'propria',
  // Com dono e texto próprios: SAU-3 e HOR-3 (João). Até lá, este mecanismo não gera pendência para eles.
  'identidade.saudacao': 'propria',
  // "Quem é o agente" (João, 18/12): o objetivo obrigatório tem pendência própria, `OBJETIVO_OBRIGATORIO`, sobre o id novo `objetivo.id`
  // (`docs/especificacoes/dev-364-quem-e-o-agente.md`, seção 3). Quando `objetivo.id` entrar na C2 e em `IDS_OBRIGAVEIS`, entra aqui também.
  'objetivo.descricao': 'propria',
  'horarios.faixas': 'propria',
  'horarios.mensagemFora': 'propria',
};

/** Rótulo do campo na mensagem genérica. Texto **PENDENTE** de aprovação da Upp (rascunho parte 2, seção 10). */
export const ROTULO_OBRIGATORIO: Readonly<Record<string, string>> = {
  'identidade.encerramento': 'o encerramento',
  'regras.conduta': 'as regras de conduta',
  'regras.cliente': 'as regras da empresa',
  'habilidades.ativas': 'as habilidades do agente',
  'conhecimento.bases': 'a base de conhecimento',
};

export function mensagemObrigatorio(campo: string): string {
  const rotulo = ROTULO_OBRIGATORIO[campo];
  return rotulo ? `Preencha ${rotulo} antes de publicar.` : 'Falta preencher um campo obrigatório antes de publicar.';
}

/** Fatos de que o mecanismo precisa além da configuração. */
export interface FatosObrigatorios {
  /** Bases vinculadas ao agente: `conhecimento.bases` não mora na configuração. */
  totalVinculos: number;
}

/**
 * `true` preenchido, `false` vazio, `undefined` quando o campo ainda não existe nesta configuração (não gera pendência: quem cria o campo
 * cria a regra dele). Texto conta depois de `trim`; lista conta se tiver ao menos um item.
 */
export function campoPreenchido(config: ConfigAgente, campo: string, fatos: FatosObrigatorios): boolean | undefined {
  if (campo === 'conhecimento.bases') return fatos.totalVinculos > 0;
  let atual: unknown = config;
  for (const parte of campo.split('.')) {
    if (atual === null || typeof atual !== 'object' || !(parte in atual)) return undefined;
    atual = (atual as Record<string, unknown>)[parte];
  }
  if (atual === null) return false;
  if (typeof atual === 'string') return atual.trim().length > 0;
  if (Array.isArray(atual)) return atual.length > 0;
  return true;
}

export interface PendenciaObrigatorio extends RegraObrigatorio {
  campo: string;
}

/** Uma pendência por obrigatório vazio, na ordem da lista do perfil. Ids repetidos contam uma vez. */
export function pendenciasDosObrigatorios(obrigatorios: readonly string[], config: ConfigAgente, fatos: FatosObrigatorios): PendenciaObrigatorio[] {
  const saida: PendenciaObrigatorio[] = [];
  for (const campo of new Set(obrigatorios)) {
    const regra = REGRA_DO_OBRIGATORIO[campo];
    if (regra === 'propria') continue;
    if (campoPreenchido(config, campo, fatos) !== false) continue;
    saida.push(regra ? { campo, ...regra } : { campo, codigo: 'CAMPO_OBRIGATORIO', mensagem: mensagemObrigatorio(campo), bloqueia: 'publicacao' });
  }
  return saida;
}
