import { HABILIDADE_CRIAR_CARD } from '../../../compartilhado/domain/config-acoes';

type Nivel = 'oculto' | 'leitura' | 'edicao';

/**
 * Ações que um objetivo liga quando é escolhido (esteira por agente, seção 3.1: no SDR, "Qualificar e registrar no CRM" liga
 * "Criar card no CRM" no passo 8). A chave é o id do objetivo no catálogo, como em `TIPO_DO_OBJETIVO` do painel.
 */
const LIGA_AO_ESCOLHER: Readonly<Record<string, readonly string[]>> = {
  'registrar-crm': [HABILIDADE_CRIAR_CARD],
};

/**
 * Lista de ações ligadas depois da escolha do objetivo (QA de 21/12, achado 3). Só liga a ação que o perfil deixa o cliente ligar e
 * desligar (nível `edicao`) e que funciona para a empresa (`funcionais`): a que a Upp travou ou escondeu fica como está.
 * Nunca desliga nada: ao trocar para outro objetivo, o que estava ligado continua ligado (não dá para saber se foi o cliente que ligou).
 */
export function ligarHabilidadesDoObjetivo(
  idObjetivo: string | null | undefined,
  ativas: readonly string[],
  nivelPorHabilidade: Readonly<Record<string, Nivel>>,
  funcionais: ReadonlySet<string>,
): string[] {
  const saida = [...ativas];
  for (const chave of (idObjetivo ? LIGA_AO_ESCOLHER[idObjetivo] : undefined) ?? []) {
    if (nivelPorHabilidade[chave] !== 'edicao' || !funcionais.has(chave) || saida.includes(chave)) continue;
    saida.push(chave);
  }
  return saida;
}
