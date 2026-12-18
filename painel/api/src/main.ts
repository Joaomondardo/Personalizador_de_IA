import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { carregarAmbiente } from './compartilhado/infrastructure/ambiente';
import { LoggerAplicacao } from './compartilhado/infrastructure/logger';
import { configurarCorpo, configurarExpress } from './compartilhado/http/configurar-express';
import { criarLogsDeRequisicao } from './compartilhado/http/log-requisicoes';
import { middlewareRequestId } from './compartilhado/http/request-id.middleware';

async function iniciar(): Promise<void> {
  // Fail-fast: variável ausente ou inválida derruba o processo antes de abrir qualquer porta.
  const ambiente = carregarAmbiente();
  if (ambiente.UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR) {
    process.stderr.write('Aviso: UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR está preenchido (rotação em andamento). Remova-o quando o Uppchannel passar a assinar só com o segredo novo.\n');
  }

  if (ambiente.SEGREDO_ENTRADA_ADMIN_ANTERIOR) {
    process.stderr.write('Aviso: SEGREDO_ENTRADA_ADMIN_ANTERIOR está preenchido (rotação do segredo de administrador em andamento). Ele ainda assina links de entrada de MASTER; remova-o assim que a rotação terminar.\n');
  }

  if (ambiente.ENTRADA_SEM_ASSINATURA) {
    process.stderr.write('Aviso: ENTRADA_SEM_ASSINATURA está ligada. Contas cliente entram só com o id da empresa, sem link assinado; a conta Upp continua exigindo assinatura.\n');
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(new LoggerAplicacao());
  configurarExpress(app, ambiente.PROXIES_CONFIAVEIS);

  app.use(middlewareRequestId);
  for (const log of criarLogsDeRequisicao(ambiente)) app.use(log);
  app.use(helmet());
  app.use(cookieParser());
  configurarCorpo(app);
  app.enableShutdownHooks();

  // Só o loopback: quem expõe a API é o rewrite do Next ou o Nginx, nunca a porta direta.
  await app.listen(ambiente.API_PORTA, '127.0.0.1');
}

iniciar().catch((erro: unknown) => {
  process.stderr.write(`${erro instanceof Error ? erro.message : String(erro)}\n`);
  process.exit(1);
});
