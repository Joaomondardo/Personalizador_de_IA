import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { JwtModule } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { ExecutionContext } from '@nestjs/common';
import { EmissorEventos } from './domain/emissor-eventos';
import { Transacao } from './domain/transacao';
import { TravaExclusiva } from './domain/trava-exclusiva';
import { FiltroExcecoes } from './http/filtro-excecoes';
import { CHAVE_PUBLICO } from './http/decorators';
import { GuardaOrigem } from './http/guarda-origem';
import { GuardaServico } from './http/guarda-servico';
import { GuardaSessao } from './http/guarda-sessao';
import { AmbienteController } from './http/ambiente.controller';
import { SaudeController } from './http/saude.controller';
import { RegistroValidadorSessao, SessaoService } from './http/sessao.service';
import { AMBIENTE, type Ambiente, carregarAmbiente } from './infrastructure/ambiente';
import { CifraCredenciais } from './infrastructure/cifra';
import { EventBus } from './infrastructure/event-bus';
import { PrismaService } from './infrastructure/prisma.service';
import { TravaPostgres } from './infrastructure/trava-postgres';
import { TransacaoPrisma } from './infrastructure/transacao.prisma';

const reflector = new Reflector();
const rotaPublica = (ec: ExecutionContext): boolean =>
  reflector.getAllAndOverride<boolean>(CHAVE_PUBLICO, [ec.getHandler(), ec.getClass()]) === true;

type ReqComParametros = { ip?: string; params?: Record<string, unknown> };
const webhookIdDaRequisicao = (req: ReqComParametros): string | null => {
  const { webhookId } = req.params ?? {};
  return typeof webhookId === 'string' ? webhookId : null;
};
const rotaDeWebhook = (ec: ExecutionContext): boolean => webhookIdDaRequisicao(ec.switchToHttp().getRequest<ReqComParametros>()) !== null;
/** Webhook: um balde por IP + webhook do agente, para um agente ruidoso (ou um atacante contra ele) não esgotar o de outro (SEC-05). */
const rastreadorDoWebhook = (req: Record<string, unknown>): string => {
  const r = req as ReqComParametros;
  const id = webhookIdDaRequisicao(r);
  return id ? `${r.ip ?? ''}|${id.trim().toLowerCase().slice(0, 40)}` : (r.ip ?? '');
};

@Global()
@Module({
  imports: [
    EventEmitterModule.forRoot({ wildcard: true, delimiter: '.' }),
    JwtModule.registerAsync({
      inject: [AMBIENTE],
      useFactory: (ambiente: Ambiente) => ({ secret: ambiente.SESSAO_SEGREDO }),
      extraProviders: [{ provide: AMBIENTE, useFactory: () => carregarAmbiente() }],
    }),
    // Dois baldes: rotas autenticadas (folgado) e rotas públicas (rígido: entrada, webhook).
    ThrottlerModule.forRoot({
      throttlers: [
        { name: 'padrao', ttl: 60_000, limit: 600, skipIf: rotaPublica },
        { name: 'publico', ttl: 60_000, limit: 30, skipIf: (ec) => !rotaPublica(ec), getTracker: rastreadorDoWebhook },
        // Teto por IP no webhook, qualquer que seja a empresa na URL: variar o webhookId não escapa do limite.
        { name: 'webhookIp', ttl: 60_000, limit: 1200, skipIf: (ec) => !rotaDeWebhook(ec) },
      ],
    }),
  ],
  controllers: [SaudeController, AmbienteController],
  providers: [
    { provide: AMBIENTE, useFactory: () => carregarAmbiente() },
    PrismaService,
    TransacaoPrisma,
    { provide: Transacao, useExisting: TransacaoPrisma },
    EventBus,
    { provide: EmissorEventos, useExisting: EventBus },
    TravaPostgres,
    { provide: TravaExclusiva, useExisting: TravaPostgres },
    CifraCredenciais,
    SessaoService,
    RegistroValidadorSessao,
    // Ordem dos guards globais: limite de taxa, token de serviço (/internal), origem (CSRF), sessão e papéis.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: GuardaServico },
    { provide: APP_GUARD, useClass: GuardaOrigem },
    { provide: APP_GUARD, useClass: GuardaSessao },
    { provide: APP_FILTER, useClass: FiltroExcecoes },
  ],
  exports: [AMBIENTE, PrismaService, Transacao, TravaExclusiva, EventBus, EmissorEventos, CifraCredenciais, SessaoService, RegistroValidadorSessao],
})
export class CompartilhadoModule {}
