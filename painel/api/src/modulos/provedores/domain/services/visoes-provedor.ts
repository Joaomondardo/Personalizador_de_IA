import type {
  CustoModelo,
  ModeloProvedor,
  ProvedorDaEmpresa,
  Provedor,
  ProvedorAdmin,
  ProvedorArmazenado,
  ProvedorDisponivel,
} from '../provedor';

export const ESFORCOS_VALIDOS = ['low', 'medium', 'high'] as const;

export interface ModeloEntrada {
  id: string;
  nome: string;
  esforcos: string[];
  /** Recomendado para formatar mensagens (ordena o seletor). Ausente = não. */
  formatacao?: boolean;
  /** Oferecido ao cliente como cartão de escolha. Ausente = não. */
  oferecer?: boolean;
  bomPara?: string;
  custo?: CustoModelo | null;
}

/**
 * Monta os modelos gravados a partir da entrada da Upp. O motor lê `providers.modelos`, então
 * `raciocinio` (tem esforços) e `formatacao` (recomendado para formatar) continuam no registro.
 */
export function montarModelos(entrada: ModeloEntrada[]): ModeloProvedor[] {
  return entrada.map((m) => {
    const esforcos = [...new Set(m.esforcos)];
    return {
      id: m.id,
      nome: m.nome,
      raciocinio: esforcos.length > 0,
      esforcos,
      formatacao: m.formatacao === true,
      oferecer: m.oferecer === true,
      bomPara: (m.bomPara ?? '').trim(),
      custo: m.custo ?? null,
    };
  });
}

export function paraProvedor(p: ProvedorArmazenado): Provedor {
  const temChave = p.credencialCifrada !== null;
  return {
    id: p.id,
    nome: p.nome,
    tipo: p.tipo,
    ativo: p.ativo,
    modelos: p.modelos,
    faixas: p.faixas,
    possuiCredencial: temChave,
    temChave,
    credencialFinal: p.credencialFinal,
    urlPrecos: p.urlPrecos,
  };
}

export function paraProvedorAdmin(p: ProvedorArmazenado): ProvedorAdmin {
  return {
    id: p.id,
    nome: p.nome,
    tipo: p.tipo,
    ativo: p.ativo,
    modelos: p.modelos,
    faixas: p.faixas,
    temChave: p.credencialCifrada !== null,
    credencialFinal: p.credencialFinal,
    urlPrecos: p.urlPrecos,
    criadoEm: p.criadoEm,
    atualizadoEm: p.atualizadoEm,
  };
}

export function paraProvedorDaEmpresa(p: ProvedorArmazenado, tenantId: string, emUso: boolean): ProvedorDaEmpresa {
  const propria = p.tenantId === tenantId;
  return {
    id: p.id,
    nome: p.nome,
    tipo: p.tipo,
    origem: propria ? 'EMPRESA' : 'UPP',
    ativo: p.ativo,
    modelos: p.modelos,
    faixas: p.faixas,
    urlPrecos: p.urlPrecos,
    temChave: p.credencialCifrada !== null,
    credencialFinal: propria ? p.credencialFinal : null,
    editavel: propria,
    emUso: propria && emUso,
    criadoEm: p.criadoEm,
    atualizadoEm: p.atualizadoEm,
  };
}

export function paraProvedorDisponivel(p: ProvedorArmazenado): ProvedorDisponivel {
  return {
    id: p.id,
    nome: p.nome,
    tipo: p.tipo,
    modelos: p.modelos,
    faixas: p.faixas,
    temChave: p.credencialCifrada !== null,
    origem: p.tenantId === null ? 'UPP' : 'EMPRESA',
    urlPrecos: /^https:\/\/\S+$/i.test(p.urlPrecos.trim()) ? p.urlPrecos.trim() : null,
  };
}
