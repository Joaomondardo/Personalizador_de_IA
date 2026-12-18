import { semChavesRetiradas, semHabilidadesRetiradas } from '../../../../compartilhado/domain/config-acoes';
import type { DefinicaoPerfil } from '../perfil';

/** `padroes` do perfil sem as habilidades retiradas em `habilidades.ativas` e `habilidades.acoes`. Mesmo objeto se não havia o que tirar. */
export function padroesSemHabilidadesRetiradas(padroes: Record<string, unknown>): Record<string, unknown> {
  const habilidades = semHabilidadesRetiradas(padroes.habilidades);
  return habilidades === padroes.habilidades ? padroes : { ...padroes, habilidades };
}

/** Definição de perfil (criar e substituir) sem as habilidades retiradas: descartadas em silêncio, no nível por habilidade e nos padrões. */
export function definicaoSemHabilidadesRetiradas(def: DefinicaoPerfil): DefinicaoPerfil {
  return { ...def, habilidades: semChavesRetiradas(def.habilidades), padroes: padroesSemHabilidadesRetiradas(def.padroes) };
}
