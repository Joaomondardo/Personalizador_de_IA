import type { ConfigAgente, EsforcoRaciocinio } from '../config-agente';

/** O que interessa de um provedor liberado à empresa para saber se a IA escolhida funciona. */
export interface ProvedorParaIa {
  id: string;
  tipo: string;
  temChave: boolean;
  modelos: ReadonlyArray<{ id: string; raciocinio: boolean; esforcos: readonly string[] }>;
}

type EscolhaIa = Pick<ConfigAgente['ia'], 'provedorId' | 'modelo' | 'esforco' | 'temperatura'>;

/** Provedor liberado e com chave, modelo que existe nele e nível de raciocínio que o modelo aceita. */
function iaFunciona(ia: EscolhaIa, provedores: readonly ProvedorParaIa[]): boolean {
  const provedor = provedores.find((p) => p.id === ia.provedorId);
  if (!provedor || (provedor.tipo === 'openai' && !provedor.temChave)) return false;
  const modelo = provedor.modelos.find((m) => m.id === ia.modelo);
  if (!modelo) return false;
  return ia.esforco === null || (modelo.raciocinio && modelo.esforcos.includes(ia.esforco));
}

/** `padroes` do perfil é JSON livre: lê só o que tem o tipo certo. */
function iaDosPadroes(padroes: Record<string, unknown>): EscolhaIa {
  const bruto = (typeof padroes.ia === 'object' && padroes.ia !== null ? padroes.ia : {}) as Record<string, unknown>;
  return {
    provedorId: typeof bruto.provedorId === 'string' ? bruto.provedorId : null,
    modelo: typeof bruto.modelo === 'string' ? bruto.modelo : '',
    esforco: typeof bruto.esforco === 'string' ? (bruto.esforco as EsforcoRaciocinio) : null,
    temperatura: typeof bruto.temperatura === 'number' ? bruto.temperatura : null,
  };
}

/**
 * A conta cliente não vê nem edita a etapa "IA e formatação" (João, 19/12), então não tem como corrigir um provedor vazio, um modelo que
 * saiu ou um nível de raciocínio incompatível. Nesses casos o agente usa provedor, modelo, nível de raciocínio e temperatura dos padrões
 * do perfil, se eles funcionarem para a empresa. Rascunho com IA que funciona fica como está. Função pura: nada é gravado no rascunho.
 */
export function comIaDoPerfil(config: ConfigAgente, padroes: Record<string, unknown>, provedores: readonly ProvedorParaIa[]): ConfigAgente {
  if (iaFunciona(config.ia, provedores)) return config;
  const padrao = iaDosPadroes(padroes);
  return iaFunciona(padrao, provedores) ? { ...config, ia: { ...config.ia, ...padrao } } : config;
}
