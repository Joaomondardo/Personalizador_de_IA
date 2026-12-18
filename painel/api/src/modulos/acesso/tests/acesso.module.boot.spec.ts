import { describe, expect, it, vi } from 'vitest';
import { RegistroValidadorSessao } from '../../../compartilhado/http/sessao.service';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { AcessoModule } from '../acesso.module';

// R-B4: em produção, a API recusa subir se o banco aceita pessoas fictícias (ou se o sinal não pode ser conferido).
function montar(nodeEnv: string, sinal: () => Promise<boolean>) {
  const registro = new RegistroValidadorSessao();
  const livro = { sinalDePessoasFicticias: vi.fn(sinal) };
  const modulo = new AcessoModule(registro, { resolver: async () => null } as never, { NODE_ENV: nodeEnv } as Ambiente, livro as never);
  return { modulo, registro, livro };
}

describe('AcessoModule: subida (R-B4)', () => {
  it('produção com o sinal true: recusa subir, com mensagem sem valores, e não registra o validador', async () => {
    const { modulo, registro } = montar('production', async () => true);
    await expect(modulo.onModuleInit()).rejects.toThrow(/Subida recusada/);
    expect(await registro.resolver({} as never)).toBeNull();
  });

  it('produção com o sinal false: sobe e registra o validador (uma vez)', async () => {
    const { modulo, registro } = montar('production', async () => false);
    await expect(modulo.onModuleInit()).resolves.toBeUndefined();
    expect(() => registro.registrar(async () => null)).toThrow();
  });

  it('produção sem conseguir ler o sinal: falha fechada', async () => {
    const { modulo } = montar('production', async () => {
      throw new Error('banco fora');
    });
    await expect(modulo.onModuleInit()).rejects.toThrow(/Subida recusada/);
  });

  it('development e test não consultam o sinal', async () => {
    for (const env of ['development', 'test']) {
      const { modulo, livro } = montar(env, async () => true);
      await expect(modulo.onModuleInit()).resolves.toBeUndefined();
      expect(livro.sinalDePessoasFicticias).not.toHaveBeenCalled();
    }
  });
});
