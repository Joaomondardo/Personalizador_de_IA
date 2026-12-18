import { Global, Module } from '@nestjs/common';
import { AtendimentoApiService } from './application/api/atendimento-api.service';
import { AtendimentoApi } from './application/api/atendimento.api';
import { ListarEnviosSimuladosUseCase } from './application/use-cases/listar-envios-simulados.use-case';
import { ProcessarMensagemUseCase } from './application/use-cases/processar-mensagem.use-case';
import { ReceberWebhookUseCase } from './application/use-cases/receber-webhook.use-case';
import { ResponderMensagemUseCase } from './application/use-cases/responder-mensagem.use-case';
import { CONFIG_WEBHOOK } from './application/ports/config-webhook.port';
import { CONVERSAS_ENCERRADAS_REPOSITORIO } from './application/ports/conversas-encerradas-repositorio.port';
import { FALHAS_REPOSITORIO } from './application/ports/falhas-repositorio.port';
import { RASTROS_REPOSITORIO } from './application/ports/rastros-repositorio.port';
import { RegistroRastro } from './application/services/registro-rastro';
import { ConversasUseCase } from './application/use-cases/conversas.use-case';
import { RastrosPrismaRepository } from './infrastructure/repositories/rastros.prisma-repository';
import { GuardaConversaEncerrada } from './application/services/guarda-conversa-encerrada';
import { RegistroFalhas } from './application/services/registro-falhas';
import { FalhasMensagemUseCase } from './application/use-cases/falhas-mensagem.use-case';
import { TetoWebhookEmpresa } from './application/services/teto-webhook-empresa';
import { ConfigWebhookPrismaRepository } from './infrastructure/repositories/config-webhook.prisma-repository';
import { ConversasEncerradasPrismaRepository } from './infrastructure/repositories/conversas-encerradas.prisma-repository';
import { FalhasPrismaRepository } from './infrastructure/repositories/falhas.prisma-repository';
import { LimpezaFalhas } from './infrastructure/jobs/limpeza-falhas';
import { RegistroJobsAtendimento } from './infrastructure/jobs/registro-jobs-atendimento';
import { FalhasMensagemController } from './presentation/controllers/falhas-mensagem.controller';
import { SimuladorController } from './presentation/controllers/simulador.controller';
import { SequenciaInterrompidaListener } from './infrastructure/adapters/sequencia-interrompida.listener';
import { WebhookController } from './presentation/controllers/webhook.controller';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [WebhookController, SimuladorController, FalhasMensagemController],
  providers: [
    ReceberWebhookUseCase,
    TetoWebhookEmpresa,
    { provide: CONFIG_WEBHOOK, useClass: ConfigWebhookPrismaRepository },
    { provide: FALHAS_REPOSITORIO, useClass: FalhasPrismaRepository },
    RegistroFalhas,
    // Rastro de execução (execution_traces) e tela Conversas.
    { provide: RASTROS_REPOSITORIO, useClass: RastrosPrismaRepository },
    RegistroRastro,
    ConversasUseCase,
    { provide: CONVERSAS_ENCERRADAS_REPOSITORIO, useClass: ConversasEncerradasPrismaRepository },
    GuardaConversaEncerrada,
    FalhasMensagemUseCase,
    LimpezaFalhas,
    ProcessarMensagemUseCase,
    ResponderMensagemUseCase,
    ListarEnviosSimuladosUseCase,
    RegistroJobsAtendimento,
    SequenciaInterrompidaListener,
    AtendimentoApiService,
    { provide: AtendimentoApi, useExisting: AtendimentoApiService },
  ],
  exports: [AtendimentoApi],
})
export class AtendimentoModule {}
