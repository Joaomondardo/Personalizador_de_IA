import { CAMPOS_PERMISSAO } from '../config-agente';
import { CAMPOS_HORARIO } from '../../../../compartilhado/domain/horario';
import { jsonCanonico } from '../hash';
import { type ContextoResumo, type MudancasEtapa, diferenca } from './resumo-por-etapa';
import { ETAPAS_DO_EDITOR } from './rotulos-campos';

export interface DiferencaCampo {
  campo: string;
  de: unknown;
  para: unknown;
}

type Registro = Record<string, unknown>;
const ehRegistro = (v: unknown): v is Registro => typeof v === 'object' && v !== null && !Array.isArray(v);

function ler(config: Registro, campo: string): unknown {
  const [secao, nome] = campo.split('.') as [string, string];
  const s = config[secao];
  return ehRegistro(s) ? s[nome] : undefined;
}

/**
 * Diferença campo a campo entre duas configs já projetadas para o papel (campo oculto não existe nelas,
 * então nunca aparece na comparação). `conhecimento.bases` compara só base e revisão.
 */
export function compararConfigs(a: Registro, b: Registro): DiferencaCampo[] {
  const diferencas: DiferencaCampo[] = [];
  // O horário da equipe não tem folha de permissão (regra fixa, vale para todo perfil): entra na comparação depois das folhas do perfil.
  for (const campo of [...CAMPOS_PERMISSAO, ...CAMPOS_HORARIO]) {
    let de = ler(a, campo);
    let para = ler(b, campo);
    if (de === undefined && para === undefined) continue;
    // Versão antiga sem a seção de memória vale "sessao": não é uma mudança.
    if (campo === 'memoria.modo') {
      de ??= 'sessao';
      para ??= 'sessao';
    }
    if (campo === 'conhecimento.bases') {
      const resumo = (v: unknown) =>
        Array.isArray(v)
          ? v.filter(ehRegistro).map((x) => ({ baseId: x.baseId, revisaoId: x.revisaoId, baseNome: x.baseNome, numero: x.numero }))
          : [];
      de = resumo(de);
      para = resumo(para);
      const chave = (v: unknown) => jsonCanonico((v as Array<Registro>).map((x) => [x.baseId, x.revisaoId]));
      if (chave(de) === chave(para)) continue;
    } else if (jsonCanonico(de) === jsonCanonico(para)) {
      continue;
    }
    diferencas.push({ campo, de: de ?? null, para: para ?? null });
  }
  return diferencas;
}

export { ETAPAS_DO_EDITOR, type EtapaDoEditor, etapaDoEditor } from './rotulos-campos';

/**
 * HIS-1 (DEV-366), contrato C10: a comparação é uma lista por etapa do editor, na ordem da tela, só com as etapas que mudaram; dentro da
 * etapa, os campos na ordem de `CAMPOS_COMPARADOS` (resumo-por-etapa.ts). Cada mudança já vem com rótulo e texto legível. O mesmo formato serve à revisão final.
 * Não usa `compararConfigs` (restaurar e a revisão final a usam por dentro): mudar só a ordem de uma lista aparece nela e não aqui (seção 4.3).
 */
export function compararPorEtapa(a: Registro, b: Registro, ctx: ContextoResumo): MudancasEtapa[] {
  return ETAPAS_DO_EDITOR.map((etapa) => diferenca(etapa, a, b, ctx)).filter((e): e is MudancasEtapa => e !== null);
}
