import type { EntradaConsultaBase, SaidaMotorConsultaBase } from '../../domain/consulta-base';
import type { EntradaExecucao, SaidaMotor, SaudeMotor } from '../../domain/execucao';

/** Falha de comunicação com o motor (fora do ar, timeout, HTTP de erro, resposta fora do contrato). */
export class ErroMotor extends Error {
  constructor(
    readonly motivo: 'INDISPONIVEL' | 'TEMPO_ESGOTADO' | 'HTTP' | 'FORA_DO_CONTRATO' | 'ROTA_AUSENTE',
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroMotor';
  }
}

/** Porta do motor Python. O adaptador HTTP vive em infrastructure/adapters. */
export interface MotorPort {
  /** Lança `ErroMotor` se o motor não responder; quem chama (ExecucaoApi) converte em `erro_interno`. Uma tentativa só. */
  executar(entrada: EntradaExecucao, requestId: string): Promise<SaidaMotor>;
  /** `POST /v1/consultar-base`: uma pergunta contra uma revisão de base. Lança `ErroMotor` se o motor não responder (uma tentativa só). */
  consultarBase(entrada: EntradaConsultaBase, requestId: string): Promise<SaidaMotorConsultaBase>;
  /** `GET /saude`. Nunca lança: motor fora do ar vira `{ disponivel: false }`. */
  saude(): Promise<SaudeMotor>;
}

export const MOTOR_PORT = Symbol('MotorPort');
