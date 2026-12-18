import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, NestFactory, Reflector } from '@nestjs/core';
import type { INestApplicationContext } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module';
import { CHAVE_PAPEIS, CHAVE_PUBLICO, CHAVE_SOMENTE_CLIENTE } from '../http/decorators';

/**
 * SEC-004: toda rota precisa declarar a quem pertence. Sem declaração, qualquer conta autenticada (inclusive a
 * conta Upp numa rota de dado de cliente, ou um cliente numa rota da Upp) entraria. Uma rota nova sem decorator
 * quebra este teste, em vez de ficar aberta por esquecimento.
 */
const ESCOPOS_UPP = new Set(['MASTER', 'UPP']);

/** Rotas que valem para qualquer conta autenticada, de propósito (cada uma com o motivo). */
const QUALQUER_CONTA = new Map<string, string>([
  ['GET /auth/sessao', 'devolve a própria sessão (conta Upp ou cliente)'],
  ['GET /profiles', 'catálogo de perfis: a Upp vê completo, o cliente vê a projeção por campo (permissões do perfil)'],
  ['GET /profiles/:id', 'idem: a visão é projetada conforme a conta'],
  ['GET /eventos', 'SSE da própria conta; o hub filtra por tenant'],
]);

let app: INestApplicationContext;

beforeAll(async () => {
  process.env.WORKER_ATIVO = 'false';
  app = await NestFactory.createApplicationContext(AppModule, { logger: false });
});
afterAll(async () => app?.close());

function juntar(...partes: Array<string | undefined>): string {
  return '/' + partes.flatMap((p) => (p ?? '').split('/')).filter(Boolean).join('/');
}

const METODOS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD'];

describe('SEC-004: toda rota declara o escopo', () => {
  it('cada rota é @Publico, @SomenteCliente, @Papeis restrito à conta Upp, rota interna ou está na lista de exceções', () => {
    const descoberta = app.get(DiscoveryService);
    const refletor = app.get(Reflector);
    const sem: string[] = [];
    const usadasDaLista = new Set<string>();
    let total = 0;

    for (const wrapper of descoberta.getControllers()) {
      const { instance, metatype } = wrapper;
      if (!instance || !metatype) continue;
      const base = Reflect.getMetadata(PATH_METADATA, metatype) as string | string[] | undefined;
      const prefixo = Array.isArray(base) ? base[0] : base;
      const proto = Object.getPrototypeOf(instance) as Record<string, unknown>;
      for (const nome of Object.getOwnPropertyNames(proto)) {
        const handler = proto[nome];
        if (nome === 'constructor' || typeof handler !== 'function') continue;
        const metodo = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
        if (metodo === undefined) continue;
        const caminhoRota = Reflect.getMetadata(PATH_METADATA, handler) as string | string[] | undefined;
        const rotulo = `${METODOS[metodo] ?? metodo} ${juntar(prefixo, Array.isArray(caminhoRota) ? caminhoRota[0] : caminhoRota)}`;
        total++;

        const alvos = [handler as (...a: unknown[]) => unknown, metatype];
        const publico = refletor.getAllAndOverride<boolean>(CHAVE_PUBLICO, alvos);
        const somenteCliente = refletor.getAllAndOverride<boolean>(CHAVE_SOMENTE_CLIENTE, alvos);
        const papeis = refletor.getAllAndOverride<string[] | undefined>(CHAVE_PAPEIS, alvos);
        const soUpp = Array.isArray(papeis) && papeis.length > 0 && papeis.every((p) => ESCOPOS_UPP.has(p));
        const interna = rotulo.includes(' /internal/');
        if (publico || somenteCliente || soUpp || interna) continue;
        const chave = [...QUALQUER_CONTA.keys()].find((k) => k === rotulo);
        if (chave) {
          usadasDaLista.add(chave);
          continue;
        }
        sem.push(rotulo);
      }
    }

    expect(total).toBeGreaterThan(60); // a varredura realmente achou as rotas
    expect(sem, `rotas sem declaração de escopo:\n${sem.join('\n')}`).toEqual([]);
    // A lista de exceções não pode acumular entradas mortas.
    expect([...QUALQUER_CONTA.keys()].filter((k) => !usadasDaLista.has(k))).toEqual([]);
  });
});
