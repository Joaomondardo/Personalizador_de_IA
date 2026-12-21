import { CAMPOS_PERMISSAO } from '../config-agente';
import { CAMPOS_HORARIO } from '../../../../compartilhado/domain/horario';
import { jsonCanonico } from '../hash';
import { etapaDoCampo } from './validacao-publicacao';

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

/**
 * Etapas do editor do agente, na ordem da tela (`ETAPAS` do web). Na tela, a IA e a formatação são uma etapa só (`respostas`, "IA e
 * formatação"); a validação de publicação ainda separa `ia`. A revisão e a etapa da empresa não têm campos da config.
 */
export const ETAPAS_DO_EDITOR = ['quem', 'objetivo', 'identidade', 'tom', 'regras', 'conhecimento', 'horarios', 'habilidades', 'respostas'] as const;
export type EtapaDoEditor = (typeof ETAPAS_DO_EDITOR)[number];

/** Etapa do editor de um campo (id do C2): a da validação de publicação, com `ia` dentro de `respostas`, como na tela. */
export function etapaDoEditor(campo: string): EtapaDoEditor {
  const etapa = etapaDoCampo(campo);
  return etapa === 'ia' || etapa === 'revisao' ? 'respostas' : etapa;
}

/** Mudanças de uma etapa do editor: os campos que mudaram, cada um com o antes (`de`) e o depois (`para`). */
export interface MudancasDaEtapa<E extends string = EtapaDoEditor> {
  etapa: E;
  mudancas: DiferencaCampo[];
}

/**
 * HIS-1 (DEV-366), contrato C10 (João, 18/12, como dono da E5; respostas, seção 5.4, itens 45 e 57): a comparação é uma lista por etapa
 * do editor, na ordem da tela, só com as etapas que mudaram; dentro da etapa, os campos na ordem de `CAMPOS_PERMISSAO`. Os rótulos ficam
 * com quem mostra (os títulos das etapas e dos campos já estão no web). O mesmo formato serve à revisão final antes de publicar.
 */
export function compararPorEtapa(diferencas: DiferencaCampo[]): MudancasDaEtapa[] {
  return ETAPAS_DO_EDITOR.map((etapa) => ({ etapa, mudancas: diferencas.filter((d) => etapaDoEditor(d.campo) === etapa) })).filter((e) => e.mudancas.length > 0);
}
