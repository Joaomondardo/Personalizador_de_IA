// Todas as rotas HTTP do `AppModule`, com os metadados que o guard lê. Serve aos testes que varrem a API inteira sem uma lista escrita à mão:
// rota nova entra na varredura sozinha.
import type { INestApplicationContext } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { CHAVE_PAPEIS, CHAVE_PUBLICO, CHAVE_SOMENTE_CLIENTE } from '../http/decorators';

export interface RotaDescoberta {
  /** Ex.: `GET /agents/:id`. */
  rotulo: string;
  metodo: string;
  caminho: string;
  publico: boolean;
  somenteCliente: boolean;
  /** `undefined`: sem `@Papeis` (qualquer papel com acesso). */
  papeis: string[] | undefined;
}

const METODOS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD'];
const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const juntar = (...partes: Array<string | undefined>) => '/' + partes.flatMap((p) => (p ?? '').split('/')).filter(Boolean).join('/');

export function descobrirRotas(app: INestApplicationContext): RotaDescoberta[] {
  const refletor = app.get(Reflector);
  const rotas: RotaDescoberta[] = [];
  for (const { instance, metatype } of app.get(DiscoveryService).getControllers()) {
    if (!instance || !metatype) continue;
    const prefixo = primeiro(Reflect.getMetadata(PATH_METADATA, metatype) as string | string[] | undefined);
    const proto = Object.getPrototypeOf(instance) as Record<string, unknown>;
    for (const nome of Object.getOwnPropertyNames(proto)) {
      const handler = proto[nome];
      if (nome === 'constructor' || typeof handler !== 'function') continue;
      const codigo = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
      if (codigo === undefined) continue;
      const metodo = METODOS[codigo] ?? String(codigo);
      const caminho = juntar(prefixo, primeiro(Reflect.getMetadata(PATH_METADATA, handler) as string | string[] | undefined));
      const alvos = [handler as (...x: unknown[]) => unknown, metatype];
      rotas.push({
        rotulo: `${metodo} ${caminho}`,
        metodo,
        caminho,
        publico: refletor.getAllAndOverride<boolean>(CHAVE_PUBLICO, alvos) === true,
        somenteCliente: refletor.getAllAndOverride<boolean>(CHAVE_SOMENTE_CLIENTE, alvos) === true,
        papeis: refletor.getAllAndOverride<string[] | undefined>(CHAVE_PAPEIS, alvos),
      });
    }
  }
  return rotas;
}
