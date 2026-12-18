import { z } from 'zod';
import { idDoCanalSeguro } from '../../../canais/application/api/canais.api';
import { DEFINICOES_ACAO, type DefinicaoAcao, type PedidoAcao } from '../../domain/acao';

/** O `conversa_id` entra em caminhos de URL do canal: recusa `.`, `..`, `/`, `\`, espaço e controles já na borda do gateway. */
const conversaIdSeguro = z.string().min(1).max(200).refine(idDoCanalSeguro, 'conversa_id inválido');

const BASE = {
  tenant_id: z.string().uuid(),
  agente_id: z.string().uuid(),
  snapshot_id: z.string().uuid(),
  modo: z.enum(['producao', 'teste']),
  conversa_id: conversaIdSeguro,
};

/** Corpo já validado, em snake_case. `parametros` só tem o que o esquema da ação deixou passar. */
export interface CorpoGateway {
  tenant_id: string;
  agente_id: string;
  snapshot_id: string;
  modo: 'producao' | 'teste';
  conversa_id: string;
  acao: string;
  parametros: Record<string, unknown>;
}

/**
 * Corpo de `POST /internal/acoes` (contrato/README.md, seção 3), em snake_case: união discriminada por `acao`, cada variante com os
 * `parametros` estritos da própria ação. `.strict()`: campo desconhecido (por exemplo um destino escolhido pelo modelo) invalida o
 * pedido. Não existe campo de equipe nem de destino. Recebe as definições para os testes poderem registrar uma ação falsa.
 */
export function criarPedidoGatewaySchema(definicoes: Readonly<Record<string, DefinicaoAcao>>) {
  const variantes = Object.entries(definicoes).map(([nome, def]) =>
    z.object({ ...BASE, acao: z.literal(nome), parametros: def.parametros.default({}) }).strict(),
  );
  return z.discriminatedUnion('acao', variantes as unknown as [(typeof variantes)[number], ...(typeof variantes)[number][]]) as unknown as z.ZodType<CorpoGateway, z.ZodTypeDef, unknown>;
}

export const pedidoGatewaySchema = criarPedidoGatewaySchema(DEFINICOES_ACAO);

export function paraPedidoAcao(corpo: CorpoGateway, requestId: string): PedidoAcao {
  const parametros: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(corpo.parametros)) if (typeof valor === 'string') parametros[chave] = valor;
  return {
    tenantId: corpo.tenant_id.toLowerCase(),
    agenteId: corpo.agente_id.toLowerCase(),
    snapshotId: corpo.snapshot_id.toLowerCase(),
    modo: corpo.modo,
    conversaId: corpo.conversa_id,
    acao: corpo.acao as PedidoAcao['acao'],
    parametros,
    requestId,
  };
}

export const consultaActionLogsSchema = z.object({
  agenteId: z.string().uuid().optional(),
  conversaId: z.string().min(1).max(200).optional(),
  limite: z.coerce.number().int().min(1).max(200).optional(),
  cursor: z.string().max(300).optional(),
});

export type ConsultaActionLogs = z.infer<typeof consultaActionLogsSchema>;
