import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { AcoesApi } from '../../../acoes/application/api/acoes.api';
import type { AcaoExecutada, EntradaExecucao, SaidaExecucao, SaidaMotor } from '../../domain/execucao';
import { idRequisicaoParaMotor } from '../../domain/services/id-requisicao-motor';
import { interpretarEncerramento } from '../../domain/services/interpretar-encerramento';
import { saidaErroInterno } from '../../domain/services/saida-erro-interno';
import { ErroMotor, MOTOR_PORT, type MotorPort } from '../ports/motor.port';
import { TOKEN_AUDIT_REPOSITORIO, type TokenAuditRepositorio } from '../ports/token-audit-repositorio.port';

@Injectable()
export class ExecutarAgenteUseCase {
  private readonly logger = new Logger('Execucao');

  constructor(
    @Inject(MOTOR_PORT) private readonly motor: MotorPort,
    @Inject(TOKEN_AUDIT_REPOSITORIO) private readonly auditoria: TokenAuditRepositorio,
    @Inject(AcoesApi) private readonly acoes: AcoesApi,
  ) {}

  /** Nunca lança por falha do motor: ela vira `falha` com `erro_interno` (spec 6.7). */
  async executar(ctx: ContextoAcesso, entrada: EntradaExecucao): Promise<SaidaExecucao> {
    const inicio = Date.now();
    const requestId = idRequisicaoParaMotor(ctx.requestId);
    let saida: SaidaMotor;
    let motivoFalha: string | null = null;

    // Isolamento: um contexto de tenant só executa para o próprio tenant. Nem chama o motor e NADA é gravado
    // (gravar consumo com `paraTenant` escreveria na empresa do pedido).
    const tenantDivergente = !ctx.ehGlobal && ctx.tenantId !== entrada.tenantId;
    if (tenantDivergente) {
      saida = saidaErroInterno(0);
      motivoFalha = 'tenant_divergente';
    } else {
      try {
        // Fora de qualquer transação: a chamada ao motor pode durar até `tempo_limite_s` + 5 s.
        saida = await this.motor.executar(entrada, requestId);
      } catch (erro) {
        saida = saidaErroInterno(Date.now() - inicio);
        motivoFalha = erro instanceof ErroMotor ? erro.motivo.toLowerCase() : 'inesperado';
      }
    }

    // Motor falhou depois de o gateway já ter agido (ex.: timeout após a transferência): o `action_logs` da mesma
    // execução (mesmo `requestId`) é a verdade. Sem isso o atendimento transferiria duas vezes.
    if (saida.status === 'falha' && !tenantDivergente) saida = { ...saida, acoes: await this.completarComAcoesRegistradas(ctx, entrada, requestId, saida.acoes) };

    const resultado: SaidaExecucao = { ...saida, encerramento: interpretarEncerramento(saida.acoes), requestId };
    if (!tenantDivergente) await this.gravarConsumo(ctx, entrada, resultado, requestId);

    // Sem texto de mensagem, resposta, prompt, nome ou telefone do contato.
    this.logger.log(
      `execucao ${resultado.status}`,
      {
        requestId,
        tenantId: entrada.tenantId,
        agenteId: entrada.agenteId,
        snapshotId: entrada.snapshotId,
        modo: entrada.modo,
        status: resultado.status,
        codigoFalha: resultado.codigoFalha,
        motivoFalha,
        encerramento: resultado.encerramento,
        duracaoMs: resultado.consumo.duracaoMs,
        chamadasModelo: resultado.consumo.chamadasModelo,
        tokensEntrada: resultado.consumo.tokensEntrada,
        tokensSaida: resultado.consumo.tokensSaida,
        tokensEntradaCache: resultado.consumo.tokensEntradaCache ?? 0,
      },
    );
    return resultado;
  }

  private async completarComAcoesRegistradas(ctx: ContextoAcesso, entrada: EntradaExecucao, requestId: string, acoes: AcaoExecutada[]): Promise<AcaoExecutada[]> {
    try {
      const registradas = await this.acoes.acoesDaExecucao(ctx, entrada.tenantId, requestId);
      const extras: AcaoExecutada[] = registradas
        .filter((r) => !acoes.some((a) => a.acao === r.acao && a.sucesso === r.sucesso))
        .map((r) => ({ acao: r.acao, sucesso: r.sucesso, simulada: r.simulada, detalhe: r.detalhe }));
      return extras.length ? [...acoes, ...extras] : acoes;
    } catch (erro) {
      this.logger.error('Não foi possível consultar as ações registradas da execução.', erro instanceof Error ? erro.message : String(erro));
      return acoes;
    }
  }

  /** Falha ao gravar o consumo não pode perder a resposta ao contato: registra no log e segue. */
  private async gravarConsumo(ctx: ContextoAcesso, entrada: EntradaExecucao, s: SaidaExecucao, requestId: string): Promise<void> {
    try {
      await this.auditoria.registrar(ctx.ehGlobal ? ctx.paraTenant(entrada.tenantId) : ctx, {
        tenantId: entrada.tenantId,
        agenteId: entrada.agenteId,
        snapshotId: entrada.snapshotId,
        modo: entrada.modo,
        modelo: s.consumo.modelo,
        tokensEntrada: s.consumo.tokensEntrada,
        tokensSaida: s.consumo.tokensSaida,
        tokensEntradaCache: s.consumo.tokensEntradaCache ?? 0,
        chamadasModelo: s.consumo.chamadasModelo,
        duracaoMs: s.consumo.duracaoMs,
        status: s.status,
        codigoFalha: s.codigoFalha,
        demonstracao: s.demonstracao,
        requestId,
      });
    } catch (erro) {
      this.logger.error('Não foi possível gravar o consumo da execução.', erro instanceof Error ? erro.message : String(erro));
    }
  }
}
