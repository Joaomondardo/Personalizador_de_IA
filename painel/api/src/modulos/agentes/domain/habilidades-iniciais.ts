import { HABILIDADE_ANOTAR_CARD, HABILIDADES_COM_CONFIG_DE_ACAO } from '../../../compartilhado/domain/config-acoes';

type Nivel = 'oculto' | 'leitura' | 'edicao';

/**
 * Habilidades que já nascem ligadas no agente novo (retorno do Luciano de 19/12): as padrão do perfil MAIS as que o perfil libera
 * para o cliente (nível `edicao`), existem e funcionam, e não precisam de configuração para servir. As que precisam de configuração
 * (equipe, etiqueta, painel...) NÃO ligam sozinhas: a tela as mostra como "Sugerida para este agente". `anotar_card` também fica de
 * fora: só age num card que o próprio agente criou na conversa, então ligá-la sozinha não ajuda. A Upp tira uma habilidade da lista
 * deixando o nível dela como `oculto` ou `leitura` no perfil.
 */
export function habilidadesIniciais(
  padrao: readonly string[],
  nivelPorHabilidade: Readonly<Record<string, Nivel>>,
  funcionais: ReadonlySet<string>,
): string[] {
  const saida = [...padrao];
  for (const [chave, nivel] of Object.entries(nivelPorHabilidade)) {
    if (nivel !== 'edicao' || !funcionais.has(chave) || saida.includes(chave)) continue;
    if (HABILIDADES_COM_CONFIG_DE_ACAO.includes(chave) || chave === HABILIDADE_ANOTAR_CARD) continue;
    saida.push(chave);
  }
  return saida;
}
