// Registro da Upp (DEV-361, entrega 7): quem fez o que na empresa, com o nome da pessoa. So a area da Upp chama; o cliente recebe 403.
import { api } from '@/lib/api';

export interface LinhaRegistro {
  id: string;
  quando: string;
  pessoa: string;
  origem: 'UPP' | 'CLIENTE' | 'SISTEMA';
  tipo: string;
  /** Texto pronto, escrito pela API ("Publicou a versão 4"). */
  acao: string;
  versao: number | null;
  revisao: number | null;
  /** Nomes tecnicos dos campos alterados, nunca o conteudo. */
  campos: string[];
}

export interface PaginaRegistro {
  itens: LinhaRegistro[];
  proximoCursor: string | null;
}

export const registroApi = {
  daEmpresa: (tenantId: string, cursor?: string, sinal?: AbortSignal) =>
    api.get<PaginaRegistro>(`/tenants/${encodeURIComponent(tenantId)}/empresa/registro`, { consulta: { limite: 25, cursor }, sinal }),
  doAgente: (tenantId: string, agenteId: string, cursor?: string, sinal?: AbortSignal) =>
    api.get<PaginaRegistro>(`/tenants/${encodeURIComponent(tenantId)}/agents/${encodeURIComponent(agenteId)}/registro`, { consulta: { limite: 25, cursor }, sinal }),
};
