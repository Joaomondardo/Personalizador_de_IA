import type { RegistroSimulado } from '../../domain/canal';

/** Leitura do que o canal simulado registrou (a implementação guarda em memória). */
export interface LeitorEnviosSimulados {
  listar(tenantId: string): RegistroSimulado[];
}

export const LEITOR_ENVIOS_SIMULADOS = Symbol('LeitorEnviosSimulados');
