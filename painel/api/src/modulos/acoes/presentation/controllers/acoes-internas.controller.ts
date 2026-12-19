import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, RequestId, SemLimiteDeTaxa } from '../../../../compartilhado/http/decorators';
import { ExecutarAcaoUseCase } from '../../application/use-cases/executar-acao.use-case';
import type { ResultadoAcao } from '../../domain/acao';
import { paraPedidoAcao, pedidoGatewaySchema } from '../schemas/acoes.schema';

type RespostaGateway = Omit<ResultadoAcao, 'detalheModelo' | 'despedidaEnviada'> & { detalhe_modelo?: string; despedida_enviada?: true };

/**
 * Gateway de ações chamado pelo motor. O `GuardaServico` global exige o token de serviço em `/internal/*`
 * (401 sem ele) e o proxy do Next nunca expõe `/internal`. Erro de validação NÃO é HTTP de erro:
 * contrato seção 3, `200` com `sucesso = false` (o erro volta ao modelo como resultado da ferramenta).
 * `@HttpCode(200)`: o motor trata qualquer status diferente de 200 como "ação não confirmada".
 */
@Controller('internal')
@SemLimiteDeTaxa()
export class AcoesInternasController {
  constructor(private readonly executar: ExecutarAcaoUseCase) {}

  @Post('acoes')
  @HttpCode(200)
  async acoes(@Ctx() ctx: ContextoAcesso, @RequestId() requestId: string, @Body() corpo: unknown): Promise<RespostaGateway> {
    const r = pedidoGatewaySchema.safeParse(corpo);
    if (!r.success) {
      const modo = (corpo as { modo?: unknown } | null)?.modo;
      return { sucesso: false, simulada: modo === 'teste', detalhe: 'O pedido de ação está incompleto ou fora do formato.', dados: null };
    }
    const { detalheModelo, despedidaEnviada, ...resto } = await this.executar.executar(ctx, paraPedidoAcao(r.data, requestId));
    // Contrato em snake_case: `detalhe_modelo` aparece no teste com sucesso (no lugar do aviso de simulação) e na falha de consulta
    // ao catálogo, em teste e em produção (a instrução de como seguir a conversa); quando vem, o motor o dá ao modelo no lugar de
    // `detalhe`. `despedida_enviada` só aparece quando o encerramento falhou depois da despedida.
    return { ...resto, ...(detalheModelo ? { detalhe_modelo: detalheModelo } : {}), ...(despedidaEnviada ? { despedida_enviada: true as const } : {}) };
  }
}
