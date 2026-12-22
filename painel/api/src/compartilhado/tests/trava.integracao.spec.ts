import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { afterAll, describe, expect, it } from 'vitest';
import type { TravaExclusiva } from '../domain/trava-exclusiva';
import { carregarAmbiente } from '../infrastructure/ambiente';
import { FilaPorChave } from '../infrastructure/fila-por-chave';
import { TravaMemoria } from '../infrastructure/trava-memoria';
import { classeDaChave, TravaPostgres } from '../infrastructure/trava-postgres';

Logger.overrideLogger(false);

const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

describe('FilaPorChave (camada local da trava)', () => {
  it('serializa a mesma chave, preserva a ordem e paralelo entre chaves diferentes', async () => {
    const f = new FilaPorChave();
    const log: string[] = [];
    let ativos = 0;
    let maxAtivos = 0;
    const tarefa = (nome: string, ms: number) => async () => {
      ativos++;
      maxAtivos = Math.max(maxAtivos, ativos);
      log.push(`ini:${nome}`);
      await dormir(ms);
      log.push(`fim:${nome}`);
      ativos--;
    };
    await Promise.all([f.executar('c1', tarefa('a', 30)), f.executar('c1', tarefa('b', 5)), f.executar('c1', tarefa('c', 1))]);
    expect(log).toEqual(['ini:a', 'fim:a', 'ini:b', 'fim:b', 'ini:c', 'fim:c']);
    expect(maxAtivos).toBe(1);
    const log2: string[] = [];
    await Promise.all([f.executar('x', async () => { await dormir(20); log2.push('x'); }), f.executar('y', async () => void log2.push('y'))]);
    expect(log2).toEqual(['y', 'x']);
    expect(f.pendentes).toBe(0);
  });

  it('uma tarefa que falha não trava as seguintes', async () => {
    const f = new FilaPorChave();
    const a = f.executar('k', async () => { throw new Error('x'); });
    const b = f.executar('k', async () => 'ok');
    await expect(a).rejects.toThrow('x');
    await expect(b).resolves.toBe('ok');
  });
});

function contratoDaTrava(nome: string, criar: () => TravaExclusiva[], encerrar?: (travas: TravaExclusiva[]) => Promise<void>) {
  describe(nome, () => {
    const criadas: TravaExclusiva[] = [];
    afterAll(async () => {
      await encerrar?.(criadas);
    });
    const nova = () => {
      const [t] = criar();
      criadas.push(t as TravaExclusiva);
      return t as TravaExclusiva;
    };

    it('executar: mesma chave nunca roda junto e mantém a ordem de chegada; chaves diferentes rodam em paralelo', async () => {
      const t = nova();
      const chave = `teste:${randomUUID()}`;
      const outra = `teste:${randomUUID()}`;
      const log: string[] = [];
      let ativos = 0;
      let max = 0;
      const tarefa = (n: string, ms: number) => async () => {
        ativos++;
        max = Math.max(max, ativos);
        log.push(`ini:${n}`);
        await dormir(ms);
        log.push(`fim:${n}`);
        ativos--;
      };
      await Promise.all([t.executar(chave, tarefa('a', 40)), t.executar(chave, tarefa('b', 5)), t.executar(chave, tarefa('c', 1)), t.executar(outra, tarefa('o', 5))]);
      expect(max).toBe(2); // a mesma chave nunca passa de 1; a outra chave roda ao lado
      expect(log.filter((x) => /:(a|b|c)$/.test(x))).toEqual(['ini:a', 'fim:a', 'ini:b', 'fim:b', 'ini:c', 'fim:c']);
      expect(log.indexOf('ini:o')).toBeLessThan(log.indexOf('fim:a'));
    });

    it('executar: a trava é solta quando a tarefa lança', async () => {
      const t = nova();
      const chave = `teste:${randomUUID()}`;
      await expect(t.executar(chave, async () => { throw new Error('boom'); })).rejects.toThrow('boom');
      await expect(t.executar(chave, async () => 'depois')).resolves.toBe('depois');
    });

    it('tentar: devolve obtida=false enquanto a chave está em uso e obtém depois que solta', async () => {
      const t = nova();
      const chave = `teste:${randomUUID()}`;
      let liberar!: () => void;
      const segurando = t.tentar(chave, () => new Promise<string>((ok) => { liberar = () => ok('primeira'); }));
      await dormir(50);
      expect(await t.tentar(chave, async () => 'segunda')).toEqual({ obtida: false });
      liberar();
      expect(await segurando).toEqual({ obtida: true, valor: 'primeira' });
      expect(await t.tentar(chave, async () => 'terceira')).toEqual({ obtida: true, valor: 'terceira' });
    });

    it('tentar: a trava é solta quando a tarefa lança', async () => {
      const t = nova();
      const chave = `teste:${randomUUID()}`;
      await expect(t.tentar(chave, async () => { throw new Error('boom'); })).rejects.toThrow('boom');
      expect(await t.tentar(chave, async () => 'ok')).toEqual({ obtida: true, valor: 'ok' });
    });
  });
}

contratoDaTrava('TravaMemoria', () => [new TravaMemoria()]);
contratoDaTrava(
  'TravaPostgres (pg_advisory_lock)',
  () => [new TravaPostgres(carregarAmbiente())],
  async (travas) => {
    for (const t of travas) await (t as TravaPostgres).onModuleDestroy();
  },
);

describe('TravaPostgres entre "processos"', () => {
  it('duas instâncias independentes (como dois processos) respeitam a mesma chave, em executar e em tentar', async () => {
    const a = new TravaPostgres(carregarAmbiente());
    const b = new TravaPostgres(carregarAmbiente());
    try {
      const chave = `teste:${randomUUID()}`;
      let ativos = 0;
      let max = 0;
      const tarefa = (ms: number) => async () => {
        ativos++;
        max = Math.max(max, ativos);
        await dormir(ms);
        ativos--;
      };
      await Promise.all([a.executar(chave, tarefa(40)), b.executar(chave, tarefa(40)), a.executar(chave, tarefa(10)), b.executar(chave, tarefa(10))]);
      expect(max).toBe(1);

      let liberar!: () => void;
      const segurando = a.executar(chave, () => new Promise<void>((ok) => { liberar = ok; }));
      await dormir(60);
      expect(await b.tentar(chave, async () => 'x')).toEqual({ obtida: false });
      liberar();
      await segurando;
      expect(await b.tentar(chave, async () => 'x')).toEqual({ obtida: true, valor: 'x' });
    } finally {
      await a.onModuleDestroy();
      await b.onModuleDestroy();
    }
  });
});

describe('TravaPostgres: orçamento de conexões por classe de chave (SEC-01)', () => {
  it('classeDaChave separa acao, teste e atendimento; o resto cai em outras', () => {
    expect(classeDaChave('acao:t|s|c|transferir_atendimento|r')).toBe('acao');
    expect(classeDaChave('acao-card:t|a|c|real')).toBe('acao-card');
    expect(classeDaChave('teste:t:a:u')).toBe('teste');
    expect(classeDaChave('atendimento:t:conv')).toBe('atendimento');
    expect(classeDaChave('coleta-numeros:t')).toBe('coleta-numeros');
    expect(classeDaChave('qualquer:coisa')).toBe('outras');
    expect(classeDaChave('sem-prefixo')).toBe('outras');
  });

  it('com testes e atendimentos presos até o limite, a trava acao: conclui em menos de 2 s e as demais falham rápido, com erro explícito', async () => {
    const t = new TravaPostgres(carregarAmbiente());
    const liberar: Array<() => void> = [];
    const presas: Array<Promise<unknown>> = [];
    const prender = (chave: string) => presas.push(t.executar(chave, () => new Promise<void>((ok) => liberar.push(ok))));
    try {
      for (let i = 0; i < 4; i++) prender(`teste:${randomUUID()}`);
      for (let i = 0; i < 6; i++) prender(`atendimento:${randomUUID()}`);
      await dormir(400);
      expect(liberar).toHaveLength(10);

      // Mais um teste e mais um atendimento: sem conexão livre, falham no prazo curto (503), em vez de esperar sem fim.
      const inicioTeste = Date.now();
      await expect(t.tentar(`teste:${randomUUID()}`, async () => 'x')).rejects.toMatchObject({ codigo: 'TRAVA_INDISPONIVEL', status: 503 });
      expect(Date.now() - inicioTeste).toBeLessThan(3500);
      await expect(t.executar(`atendimento:${randomUUID()}`, async () => 'x')).rejects.toMatchObject({ codigo: 'TRAVA_INDISPONIVEL' });

      // A classe acao: tem orçamento próprio e não sente os testes e atendimentos presos.
      const inicio = Date.now();
      await expect(t.executar(`acao:${randomUUID()}`, async () => 'concluiu')).resolves.toBe('concluiu');
      await expect(t.tentar(`acao:${randomUUID()}`, async () => 'tentou')).resolves.toEqual({ obtida: true, valor: 'tentou' });
      expect(Date.now() - inicio).toBeLessThan(2000);
    } finally {
      for (const l of liberar) l();
      await Promise.allSettled(presas);
      await t.onModuleDestroy();
    }
  }, 30_000);
});
