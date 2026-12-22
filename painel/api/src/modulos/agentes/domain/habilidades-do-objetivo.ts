import { HABILIDADE_CRIAR_CARD, HABILIDADE_LER_ATIVIDADE, HABILIDADE_LER_NUMEROS } from '../../../compartilhado/domain/config-acoes';

type Nivel = 'oculto' | 'leitura' | 'edicao';

/**
 * Ações que um objetivo liga quando é escolhido (esteira por agente, seção 3.1: no SDR, "Qualificar e registrar no CRM" liga
 * "Criar card no CRM" no passo 8). A chave é o id do objetivo no catálogo, como em `TIPO_DO_OBJETIVO` do painel.
 */
const LIGA_AO_ESCOLHER: Readonly<Record<string, readonly string[]>> = {
  'registrar-crm': [HABILIDADE_CRIAR_CARD],
  'relatorio-agentes': [HABILIDADE_LER_ATIVIDADE],
  'relatorio-atendimento': [HABILIDADE_LER_NUMEROS],
  'relatorio-completo': [HABILIDADE_LER_ATIVIDADE, HABILIDADE_LER_NUMEROS],
};

/**
 * Habilidades que, TRAVADAS no perfil (nível `leitura`), seguem o objetivo: o cliente as vê e não mexe, então quem liga e desliga é a
 * troca de objetivo (Gestor de Relatórios; docs/especificacoes/gestores-leitura-dos-numeros.md, seção 1).
 */
const TRAVADAS_DO_OBJETIVO: ReadonlySet<string> = new Set([HABILIDADE_LER_ATIVIDADE, HABILIDADE_LER_NUMEROS]);
/** Objetivos que não usam a habilidade travada. */
const DESLIGA_TRAVADA: Readonly<Record<string, readonly string[]>> = {
  'relatorio-atendimento': [HABILIDADE_LER_ATIVIDADE],
  'relatorio-agentes': [HABILIDADE_LER_NUMEROS],
};

/**
 * Lista de ações ligadas depois da escolha do objetivo (QA de 21/12, achado 3). Só liga a ação que o perfil deixa o cliente ligar e
 * desligar (nível `edicao`) e que funciona para a empresa (`funcionais`): a que a Upp travou ou escondeu fica como está, fora as de
 * `TRAVADAS_DO_OBJETIVO`. Nunca desliga ação editável: ao trocar para outro objetivo, o que estava ligado continua ligado (não dá para saber se foi o cliente que ligou).
 */
export function ligarHabilidadesDoObjetivo(
  idObjetivo: string | null | undefined,
  ativas: readonly string[],
  nivelPorHabilidade: Readonly<Record<string, Nivel>>,
  funcionais: ReadonlySet<string>,
): string[] {
  const desligadas = (idObjetivo ? DESLIGA_TRAVADA[idObjetivo] : undefined) ?? [];
  const saida = ativas.filter((chave) => !(desligadas.includes(chave) && nivelPorHabilidade[chave] === 'leitura'));
  for (const chave of (idObjetivo ? LIGA_AO_ESCOLHER[idObjetivo] : undefined) ?? []) {
    const nivel = nivelPorHabilidade[chave];
    const podeLigar = nivel === 'edicao' || (nivel === 'leitura' && TRAVADAS_DO_OBJETIVO.has(chave));
    if (!podeLigar || !funcionais.has(chave) || saida.includes(chave)) continue;
    saida.push(chave);
  }
  return saida;
}

/**
 * Restaurar uma versão com outro objetivo: a habilidade travada que segue o objetivo volta como estava naquela versão. O cliente não a edita,
 * então a conferência campo a campo a recusaria, e o objetivo voltaria sem a habilidade dele (ou com a do outro objetivo).
 */
export function travadasComoNaVersao(ativas: readonly string[], ativasDaVersao: readonly string[], nivelPorHabilidade: Readonly<Record<string, Nivel>>): string[] {
  const seguem = [...TRAVADAS_DO_OBJETIVO].filter((chave) => nivelPorHabilidade[chave] === 'leitura');
  return [...ativas.filter((chave) => !seguem.includes(chave)), ...seguem.filter((chave) => ativasDaVersao.includes(chave))];
}
