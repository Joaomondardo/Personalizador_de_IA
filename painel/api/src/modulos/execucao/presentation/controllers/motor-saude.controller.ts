import { Controller, Get, Inject } from '@nestjs/common';
import { Papeis } from '../../../../compartilhado/http/decorators';
import { ExecucaoApi, type SaudeMotor } from '../../application/api/execucao.api';

/**
 * Estado do motor para a tela de ambiente da Upp. Só MASTER (a equipe não vê o ambiente; DEV-361, P13). Nunca lança: motor fora do ar volta
 * 200 com `disponivel = false` (o painel mostra o aviso). Nada de URL, token nem detalhe de rede.
 */
@Controller('motor')
@Papeis('MASTER')
export class MotorSaudeController {
  constructor(@Inject(ExecucaoApi) private readonly execucao: ExecucaoApi) {}

  @Get('saude')
  saude(): Promise<SaudeMotor> {
    return this.execucao.saudeMotor();
  }
}
