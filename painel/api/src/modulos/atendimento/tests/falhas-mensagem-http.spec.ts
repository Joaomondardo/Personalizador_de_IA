import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { CHAVE_PAPEIS } from '../../../compartilhado/http/decorators';
import { FalhasMensagemController } from '../presentation/controllers/falhas-mensagem.controller';

const cabecalhos = (metodo: (...args: never[]) => unknown): Array<{ name: string; value: string }> => Reflect.getMetadata('__headers__', metodo) ?? [];
const codigoHttp = (metodo: (...args: never[]) => unknown): number => Reflect.getMetadata('__httpCode__', metodo);
const p = FalhasMensagemController.prototype;

describe('falhas de mensagem: controller', () => {
  it('só MASTER acessa, em todas as rotas', () => {
    expect(Reflect.getMetadata(CHAVE_PAPEIS, FalhasMensagemController)).toEqual(['MASTER']);
  });

  it('nenhuma resposta vai para cache e os códigos HTTP são os do contrato', () => {
    for (const m of [p.listar, p.reprocessar, p.reprocessarLote, p.descartar]) {
      expect(cabecalhos(m)).toContainEqual({ name: 'Cache-Control', value: 'no-store' });
    }
    expect(codigoHttp(p.reprocessar)).toBe(202);
    expect(codigoHttp(p.reprocessarLote)).toBe(200);
    expect(codigoHttp(p.descartar)).toBe(204);
  });
});
