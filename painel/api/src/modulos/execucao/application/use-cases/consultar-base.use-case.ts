import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import type { EntradaConsultaBase, SaidaConsultaBase, SaidaMotorConsultaBase } from '../../domain/consulta-base';
import { idRequisicaoParaMotor } from '../../domain/services/id-requisicao-motor';
import { MODELO_INDISPONIVEL } from '../../domain/services/saida-erro-interno';
import { ErroMotor, MOTOR_PORT, type MotorPort } from '../ports/motor.port';
import { TOKEN_AUDIT_REPOSITORIO, type TokenAuditRepositorio } from '../ports/token-audit-repositorio.port';

/** Resultado padrão quando o painel não conseguiu falar com o motor. Nenhum texto. */
function saidaDeFalhaDoPainel(entrada: EntradaConsultaBase, codigo: 'tempo_esgotado' | 'erro_interno', duracaoMs: number): SaidaMotorConsultaBase {
  return {
    status: 'falha',
    encontrou: false,
    resposta: '',
    trechos: [],
    modeloEmbedding: null,
    consumo: { modelo: entrada.modelo || MODELO_INDISPONIVEL, tokensEntrada: 0, tokensSaida: 0, chamadasModelo: 0, duracaoMs },
    codigoFalha: codigo,
    demonstracao: entrada.provedorTipo === 'demonstracao',
  };
}

/**
 * Consulta de teste de uma base: chama o motor (fora de qualquer transação, uma tentativa só), grava UMA linha em `token_audits`
 * (origem `teste_base`, modo TESTE, sem agente; também na falha) e devolve a saída. Nunca lança por falha do motor, salvo a rota ausente (`MOTOR_DESATUALIZADO`, 503, sem gravar nada).
 * A pergunta, a resposta e o texto dos trechos não vão a banco nem a log.
 */
@Injectable()
export class ConsultarBaseUseCase {
  private readonly logger = new Logger('Execucao');

  constructor(
    @Inject(MOTOR_PORT) private readonly motor: MotorPort,
    @Inject(TOKEN_AUDIT_REPOSITORIO) private readonly auditoria: TokenAuditRepositorio,
  ) {}

  async executar(ctx: ContextoAcesso, entrada: EntradaConsultaBase): Promise<SaidaConsultaBase> {
    const inicio = Date.now();
    const requestId = idRequisicaoParaMotor(ctx.requestId);
    // Isolamento: um contexto de tenant só consulta para o próprio tenant. Nem chama o motor e NADA é gravado.
    if (!ctx.ehGlobal && ctx.tenantId !== entrada.tenantId) {
      return { ...saidaDeFalhaDoPainel(entrada, 'erro_interno', 0), requestId };
    }
    let saida: SaidaMotorConsultaBase;
    let motivoFalha: string | null = null;
    try {
      saida = await this.motor.consultarBase(entrada, requestId);
    } catch (erro) {
      // Motor sem a rota (versão antiga): não é uma consulta feita. Nada é gravado, então não conta na cota.
      if (erro instanceof ErroMotor && erro.motivo === 'ROTA_AUSENTE') {
        this.logger.warn('consulta_base_motor_desatualizado', { requestId, tenantId: entrada.tenantId, baseId: entrada.baseId });
        throw new ErroAplicacao('MOTOR_DESATUALIZADO', 'O teste da base ainda não está disponível neste servidor. Avise a Upp.', 503);
      }
      const tempo = erro instanceof ErroMotor && erro.motivo === 'TEMPO_ESGOTADO';
      saida = saidaDeFalhaDoPainel(entrada, tempo ? 'tempo_esgotado' : 'erro_interno', Date.now() - inicio);
      motivoFalha = erro instanceof ErroMotor ? erro.motivo.toLowerCase() : 'inesperado';
    }
    const resultado: SaidaConsultaBase = { ...saida, requestId };
    await this.gravarConsumo(ctx, entrada, resultado);

    // Só ids e números: nunca a pergunta, a resposta nem o texto dos trechos.
    this.logger.log('consulta_base', {
      requestId,
      tenantId: entrada.tenantId,
      baseId: entrada.baseId,
      revisaoId: entrada.revisaoId,
      status: resultado.status,
      codigoFalha: resultado.codigoFalha,
      motivoFalha,
      trechosUsados: resultado.trechos.filter((t) => t.usado).length,
      trechosDescartados: resultado.trechos.filter((t) => !t.usado).length,
      duracaoMs: resultado.consumo.duracaoMs,
      chamadasModelo: resultado.consumo.chamadasModelo,
      tokensEntrada: resultado.consumo.tokensEntrada,
      tokensSaida: resultado.consumo.tokensSaida,
    });
    return resultado;
  }

  /** Falha ao gravar o consumo não pode perder a resposta ao gestor: registra no log e segue. */
  private async gravarConsumo(ctx: ContextoAcesso, entrada: EntradaConsultaBase, s: SaidaConsultaBase): Promise<void> {
    try {
      await this.auditoria.registrar(ctx.ehGlobal ? ctx.paraTenant(entrada.tenantId) : ctx, {
        tenantId: entrada.tenantId,
        agenteId: null,
        snapshotId: null,
        origem: 'teste_base',
        baseId: entrada.baseId,
        modo: 'teste',
        // Sem chamada ao modelo de resposta o motor já informa o modelo de embedding; `modelo` é obrigatório na tabela.
        modelo: s.consumo.modelo || entrada.modelo || MODELO_INDISPONIVEL,
        tokensEntrada: s.consumo.tokensEntrada,
        tokensSaida: s.consumo.tokensSaida,
        chamadasModelo: s.consumo.chamadasModelo,
        duracaoMs: s.consumo.duracaoMs,
        status: s.status,
        codigoFalha: s.codigoFalha,
        demonstracao: s.demonstracao,
        requestId: s.requestId,
      });
    } catch (erro) {
      this.logger.error('Não foi possível gravar o consumo da consulta à base.', erro instanceof Error ? erro.message : String(erro));
    }
  }
}
