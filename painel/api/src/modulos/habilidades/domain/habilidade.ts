export type TipoHabilidade = 'leitura' | 'acao_atendimento' | 'escrita';

export interface Habilidade {
  chave: string;
  nome: string;
  descricao: string;
  tipo: TipoHabilidade;
  /** 1 = entrega de 21/12; 2 = habilidades de escrita (adiadas). */
  fase: 1 | 2;
  implementada: boolean;
  habilitada: boolean;
  ordem: number;
}

export type MotivoChaveInvalida = 'INEXISTENTE' | 'NAO_IMPLEMENTADA' | 'DESABILITADA';

export interface ResultadoChaves {
  validas: Habilidade[];
  invalidas: Array<{ chave: string; motivo: MotivoChaveInvalida }>;
}

/** Só aparecem como funcionais as habilidades implementadas e habilitadas (spec 5.4). */
export function ehFuncional(h: Pick<Habilidade, 'implementada' | 'habilitada'>): boolean {
  return h.implementada && h.habilitada;
}

/** Visão da habilidade para a conta cliente (`/tenant/skills`). */
export interface HabilidadeDaEmpresa {
  chave: string;
  nome: string;
  descricao: string;
  tipo: TipoHabilidade;
  fase: 1 | 2;
  ordem: number;
  implementada: boolean;
  /** Estado global do catálogo (decisão da Upp). */
  liberadaPelaUpp: boolean;
  /** Escolha da empresa; sem linha em `tenant_skills` vale `true`. */
  habilitadaNaEmpresa: boolean;
  /** `implementada AND liberadaPelaUpp AND habilitadaNaEmpresa`. */
  efetiva: boolean;
}
