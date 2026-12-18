import { CAMPOS_PERMISSAO } from '../config-agente';
import { jsonCanonico } from '../hash';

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
  for (const campo of CAMPOS_PERMISSAO) {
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
