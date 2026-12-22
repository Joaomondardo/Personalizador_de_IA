// Leitura de imagem e PDF escaneado com a chave da Upp e limite diário por empresa (decisão do João, 21/12/2026).
// Banco DESCARTÁVEL com repositórios, provedores, cifra e extrator de PDF reais. Só a rede é falsa: nenhuma chamada paga.
import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { EmissorEventos } from '../../../compartilhado/domain/emissor-eventos';
import { type Ambiente, carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { CifraCredenciais } from '../../../compartilhado/infrastructure/cifra';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TransacaoPrisma } from '../../../compartilhado/infrastructure/transacao.prisma';
import { conectar, FabricaDeBancos } from '../../acesso/tests/banco-descartavel';
import type { AuditoriaApi, EventoAuditoria } from '../../auditoria/application/api/auditoria.api';
import { EmpresasApiService } from '../../empresas/application/api/empresas-api.service';
import { EmpresaPrismaRepository } from '../../empresas/infrastructure/repositories/empresa.prisma-repository';
import { JobAdiado } from '../../fila/application/api/fila.api';
import { ProvedoresApiService } from '../../provedores/application/api/provedores-api.service';
import { ConsultarProvedoresUseCase } from '../../provedores/application/use-cases/consultar-provedores.use-case';
import { ProvedoresPrismaRepository } from '../../provedores/infrastructure/repositories/provedores.prisma-repository';
import { LeituraVisaoService } from '../application/leitura-visao.service';
import type { ArmazenamentoUpload, ConteudoEmPartes } from '../application/ports/armazenamento-upload.port';
import { MENSAGEM_ARQUIVO_PERDIDO, ProcessarItemUseCase } from '../application/use-cases/processar-item.use-case';
import { MENSAGEM_LIMITE_VISAO_ATINGIDO, MENSAGEM_SEM_TEXTO, MENSAGEM_VISAO_DESLIGADA, MENSAGEM_VISAO_INDISPONIVEL } from '../domain/tipos';
import { ExtratorPdfUnpdf } from '../infrastructure/adapters/extrator-pdf.unpdf';
import { LeitorImagemOpenAi } from '../infrastructure/adapters/leitor-imagem.openai';
import { ConhecimentoPrismaRepository } from '../infrastructure/repositories/conhecimento.prisma-repository';
import { pdfComPaginas } from './pdf-de-teste';

const DA_UPP = 'sk-da-upp';
const DA_EMPRESA = 'sk-da-empresa';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const nomeModulo = 'unpdf';
const resposta = (texto: string, status = 200) =>
  new Response(JSON.stringify({ choices: [{ message: { content: texto } }], usage: { prompt_tokens: 50, completion_tokens: 5 } }), { status });

const fabrica = new FabricaDeBancos();
let dono: pg.Client;
let urlDono: string;
let prisma: PrismaService;
let ambiente: Ambiente;
let cifra: CifraCredenciais;
let repo: ConhecimentoPrismaRepository;
let empresa: string;
let base: string;
let responder: () => Promise<Response>;
let chaves: string[] = [];
let auditados: EventoAuditoria[] = [];
const arquivos = new Map<string, Buffer>();

const emPartes = (b: Buffer): ConteudoEmPartes => ({ tamanho: b.length, async *partes() { yield b; } });
const armazenamento: ArmazenamentoUpload = {
  salvar: async () => { throw new Error('não usado'); },
  // Como o disco: cada leitura traz uma cópia nova.
  ler: async (nome) => Buffer.from(arquivos.get(nome)!),
  abrir: async (nome) => emPartes(arquivos.get(nome)!),
  remover: async (nome) => void arquivos.delete(nome),
};

function montar(demonstracao = false): ProcessarItemUseCase {
  const amb = { ...ambiente, MODO_DEMONSTRACAO: demonstracao };
  const consultas = new ConsultarProvedoresUseCase(new ProvedoresPrismaRepository(prisma), amb, cifra);
  const leitor = new LeitorImagemOpenAi(new ProvedoresApiService(consultas, {} as never), amb, async (_url, init) => {
    chaves.push((init.headers as Record<string, string>).Authorization!.replace('Bearer ', ''));
    return responder();
  });
  const auditoria = { registrar: async (_c: ContextoAcesso, e: EventoAuditoria) => void auditados.push(e) } as unknown as AuditoriaApi;
  const transacao = new TransacaoPrisma(prisma);
  const empresas = new EmpresasApiService(new EmpresaPrismaRepository(prisma), {} as never, cifra);
  const leitura = new LeituraVisaoService(repo, leitor, empresas, transacao, auditoria);
  const embeddings = { obter: async () => ({ modelo: 'm', gerar: async (t: string[]) => t.map(() => Array<number>(1536).fill(0.1)) }) };
  return new ProcessarItemUseCase(
    repo, armazenamento, new ExtratorPdfUnpdf({ carregarModulo: () => import(nomeModulo) }), {} as never, leitura, {} as never, embeddings, transacao,
    { emitir: () => undefined } as unknown as EmissorEventos,
  );
}

const ctxDe = (tenant: string) => ContextoAcesso.doJob(tenant, randomUUID());

async function novaEmpresa(limite: number): Promise<{ id: string; base: string }> {
  const id = randomUUID();
  await dono.query('INSERT INTO tenants (id, nome, company, limite_paginas_visao, atualizado_em) VALUES ($1, $2, $2, $3, now())', [id, `e-${id}`, limite]);
  return { id, base: (await repo.criarBase(ctxDe(id), { nome: 'Base', descricao: '', tipo: 'DOCUMENTOS' })).id };
}
const mudarLimite = (limite: number) => dono.query('UPDATE tenants SET limite_paginas_visao = $2 WHERE id = $1', [empresa, limite]);
const cadastrarChave = (tenant: string | null, chave: string) =>
  dono.query(
    `INSERT INTO providers (id, tenant_id, nome, tipo, ativo, credencial_cifrada, credencial_final, modelos, atualizado_em) VALUES (gen_random_uuid(), $1, 'OpenAI', 'openai', true, $2, 'xxxx', '[]', now())`,
    [tenant, cifra.cifrar(chave)],
  );

/** Cria o item e processa; devolve como ele ficou. */
async function ler(conteudo: Buffer, o: { tentativa?: number; uc?: ProcessarItemUseCase; tenant?: string; baseId?: string } = {}) {
  const tenant = o.tenant ?? empresa;
  const baseId = o.baseId ?? base;
  const ctx = ctxDe(tenant);
  const nome = conteudo === PNG ? 'foto.png' : 'arquivo.pdf';
  const item = await repo.inserirItem(ctx, { baseId, itemLogicoId: randomUUID(), tipo: 'DOCUMENTO', titulo: nome, origem: nome, tamanhoBytes: conteudo.length });
  arquivos.set(item.id, conteudo);
  await (o.uc ?? montar()).executar(ctx, { baseId, itemId: item.id, modelo: 'm', arquivo: item.id }, o.tentativa ?? 5).catch(() => undefined);
  return (await dono.query('SELECT status, erro FROM knowledge_items WHERE id = $1', [item.id])).rows[0] as { status: string; erro: string | null };
}
const contas = async (tenant = empresa) =>
  (await dono.query('SELECT dia::text, paginas FROM vision_daily_pages WHERE tenant_id = $1 ORDER BY dia', [tenant])).rows as Array<{ dia: string; paginas: number }>;
const usadas = async (tenant = empresa) => (await contas(tenant)).reduce((s, c) => s + c.paginas, 0);
/** Conexões deste banco paradas numa trava. */
const esperandoTrava = async () =>
  (await dono.query('SELECT count(DISTINCT l.pid)::int AS n FROM pg_locks l JOIN pg_stat_activity a USING (pid) WHERE NOT l.granted AND a.datname = current_database()')).rows[0].n as number;
const consumo = async () => (await dono.query('SELECT paginas, tokens_entrada, midia FROM vision_usages WHERE tenant_id = $1 ORDER BY criado_em', [empresa])).rows;
const PRONTO = { status: 'PRONTO', erro: null };
const LIMITE = { status: 'ERRO', erro: MENSAGEM_LIMITE_VISAO_ATINGIDO };

beforeAll(async () => {
  await fabrica.iniciar();
  const banco = await fabrica.novo();
  urlDono = banco.urlDono;
  dono = await conectar(urlDono);
  ambiente = { ...carregarAmbiente(), DATABASE_URL: banco.urlPainel };
  cifra = new CifraCredenciais(ambiente);
  prisma = new PrismaService(ambiente);
  await prisma.onModuleInit();
  repo = new ConhecimentoPrismaRepository(prisma);
}, 240_000);
afterAll(async () => {
  await prisma?.onModuleDestroy();
  await dono?.end().catch(() => undefined);
  await fabrica.encerrar();
});
beforeEach(async () => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  await dono.query('UPDATE providers SET ativo = false');
  await cadastrarChave(null, DA_UPP);
  ({ id: empresa, base } = await novaEmpresa(100));
  responder = async () => resposta('Texto lido da imagem.');
  chaves = [];
  arquivos.clear();
  auditados = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('de quem é a chave', () => {
  it('sem chave da empresa, a leitura usa a da Upp', async () => {
    expect(await ler(PNG)).toEqual(PRONTO);
    expect(chaves).toEqual([DA_UPP]);
  });

  it('com chave da empresa, usa a dela; a de outra empresa, nunca', async () => {
    const outra = await novaEmpresa(100);
    await cadastrarChave(outra.id, 'sk-de-outra');
    expect(await ler(PNG)).toEqual(PRONTO);
    await cadastrarChave(empresa, DA_EMPRESA);
    expect(await ler(PNG)).toEqual(PRONTO);
    expect(chaves).toEqual([DA_UPP, DA_EMPRESA]);
  });

  it.each([['sem chave nenhuma', false], ['em demonstração, mesmo com chave', true]])('%s: não chama a IA, não gasta o limite e não manda o cliente a "Provedores"', async (_n, demonstracao) => {
    if (!demonstracao) await dono.query('UPDATE providers SET ativo = false');
    expect(await ler(PNG, { uc: montar(demonstracao) })).toEqual({ status: 'ERRO', erro: MENSAGEM_VISAO_INDISPONIVEL });
    expect(MENSAGEM_VISAO_INDISPONIVEL).not.toContain('Provedores');
    expect(chaves).toEqual([]);
    expect(await usadas()).toBe(0);
  });
});

describe('limite diário', () => {
  it('limite exato passa; a página seguinte não chama a IA', async () => {
    await mudarLimite(4);
    expect(await ler(pdfComPaginas(3, false))).toEqual(PRONTO);
    expect(await ler(PNG)).toEqual(PRONTO);
    expect(await usadas()).toBe(4);
    expect(await ler(PNG, { tentativa: 1 })).toEqual(LIMITE);
    expect(chaves).toHaveLength(2);
    expect(await usadas()).toBe(4);
    expect(MENSAGEM_LIMITE_VISAO_ATINGIDO).toBe('O limite de leitura de imagens de hoje acabou. Tente de novo amanhã.');
  });

  it('PDF que não cabe no que resta do dia não é enviado nem gasta; um menor ainda cabe', async () => {
    await mudarLimite(4);
    await ler(pdfComPaginas(2, false));
    // Ainda restam páginas: dizer que o limite "acabou" seria mentira.
    expect((await ler(pdfComPaginas(3, false))).erro).toBe('Este PDF escaneado tem 3 páginas e não cabe no que resta do limite de hoje. Divida o arquivo em partes menores ou envie de novo amanhã.');
    expect(await ler(pdfComPaginas(2, false))).toEqual(PRONTO);
    // Agora acabou mesmo, também para PDF de várias páginas.
    expect(await ler(pdfComPaginas(2, false))).toEqual(LIMITE);
    expect(chaves).toHaveLength(2);
  });

  it('prazo estourado: erro na primeira vez, sem repetir, e as páginas contam uma vez só', async () => {
    responder = async () => { throw new DOMException('prazo', 'TimeoutError'); };
    expect(await ler(pdfComPaginas(40, false), { tentativa: 1 })).toEqual({ status: 'ERRO', erro: 'A leitura deste arquivo demorou demais. Divida o arquivo em partes menores e envie de novo.' });
    expect(chaves).toHaveLength(1);
    expect(await usadas()).toBe(40);
    expect(arquivos.size).toBe(0);
  });

  it('conexão que cai no meio: erro na primeira vez, sem repetir, e as páginas contam uma vez só', async () => {
    responder = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } }); };
    expect(await ler(pdfComPaginas(40, false), { tentativa: 1 })).toEqual({ status: 'ERRO', erro: 'A conexão com a IA caiu no meio da leitura deste arquivo. Envie o arquivo de novo.' });
    expect(chaves).toHaveLength(1);
    expect(await usadas()).toBe(40);
    expect(arquivos.size).toBe(0);
  });

  it('falha de conexão antes do envio continua repetindo: item em processamento, arquivo guardado e nada gasto', async () => {
    responder = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); };
    expect(await ler(PNG, { tentativa: 1 })).toEqual({ status: 'PROCESSANDO', erro: null });
    expect(arquivos.size).toBe(1);
    expect(await usadas()).toBe(0);
  });

  it('no máximo duas leituras ao mesmo tempo: a terceira espera sem erro, sem reservar páginas e com o arquivo guardado', async () => {
    const soltar: Array<() => void> = [];
    responder = () => new Promise((r) => soltar.push(() => r(resposta('Texto lido da imagem.'))));
    const uc = montar();
    const lendo = [ler(PNG, { uc }), ler(PNG, { uc })];
    await vi.waitFor(() => expect(soltar).toHaveLength(2));

    const ctx = ctxDe(empresa);
    const lerArquivo = vi.spyOn(armazenamento, 'ler');
    const esperas: Array<{ id: string; rodar: () => Promise<void> }> = [];
    for (const conteudo of [PNG, pdfComPaginas(3, false)]) {
      const nome = conteudo === PNG ? 'c.png' : 'c.pdf';
      const item = await repo.inserirItem(ctx, { baseId: base, itemLogicoId: randomUUID(), tipo: 'DOCUMENTO', titulo: nome, origem: nome, tamanhoBytes: 1 });
      arquivos.set(item.id, conteudo);
      esperas.push({ id: item.id, rodar: () => uc.executar(ctx, { baseId: base, itemId: item.id, modelo: 'm', arquivo: item.id }, 5) });
    }
    for (const e of esperas) await expect(e.rodar()).rejects.toBeInstanceOf(JobAdiado);
    expect(lerArquivo).toHaveBeenCalledTimes(2);
    // Enquanto não há vaga, nem abre o arquivo de novo.
    for (const e of esperas) await expect(e.rodar()).rejects.toBeInstanceOf(JobAdiado);
    expect(lerArquivo).toHaveBeenCalledTimes(2);
    const situacao = async () => (await dono.query('SELECT status, erro FROM knowledge_items WHERE id = ANY($1)', [esperas.map((e) => e.id)])).rows;
    expect(await situacao()).toEqual(Array(2).fill({ status: 'PROCESSANDO', erro: null }));
    expect(esperas.every((e) => arquivos.has(e.id))).toBe(true);
    expect(await usadas()).toBe(2);
    expect(chaves).toHaveLength(2);

    // PDF com texto não usa a IA: passa mesmo com as duas vagas ocupadas.
    expect(await ler(pdfComPaginas(2), { uc })).toEqual(PRONTO);

    soltar.forEach((f) => f());
    expect(await Promise.all(lendo)).toEqual([PRONTO, PRONTO]);
    responder = async () => resposta('Texto lido da imagem.');
    for (const e of esperas) await e.rodar();
    expect(await situacao()).toEqual(Array(2).fill(PRONTO));
    expect(await usadas()).toBe(6);
  });

  it('arquivo que sumiu do disco antes do envio: erro claro, sem chamar a IA e sem gastar páginas', async () => {
    vi.spyOn(armazenamento, 'abrir').mockRejectedValue(new Error('ENOENT'));
    expect(await ler(PNG, { tentativa: 1 })).toEqual({ status: 'ERRO', erro: MENSAGEM_ARQUIVO_PERDIDO });
    expect(chaves).toEqual([]);
    expect(await usadas()).toBe(0);
  });

  it('leitura que falha libera a vaga', async () => {
    const uc = montar();
    responder = async () => resposta('', 400);
    for (let i = 0; i < 3; i++) await ler(PNG, { uc });
    await mudarLimite(0);
    for (let i = 0; i < 3; i++) await ler(PNG, { uc });
    await mudarLimite(100);
    responder = async () => resposta('Texto lido da imagem.');
    expect(await ler(PNG, { uc })).toEqual(PRONTO);
  });

  it('PDF maior que o limite inteiro diz isso, e não "tente amanhã"', async () => {
    await mudarLimite(2);
    const r = await ler(pdfComPaginas(3, false));
    expect(r.erro).toMatch(/tem 3 páginas.*limite é de 2 páginas por dia\. Divida o arquivo em partes menores\.$/);
    expect(chaves).toEqual([]);
    expect(await usadas()).toBe(0);
  });

  it('zero desliga a leitura', async () => {
    await mudarLimite(0);
    expect(await ler(PNG)).toEqual({ status: 'ERRO', erro: MENSAGEM_VISAO_DESLIGADA });
    expect(chaves).toEqual([]);
  });

  it('o dia vira à meia-noite de Brasília', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await mudarLimite(1);
    vi.setSystemTime(new Date('2026-12-22T02:59:59.999Z'));
    expect(await ler(PNG)).toEqual(PRONTO);
    expect(await ler(PNG)).toEqual(LIMITE);
    vi.setSystemTime(new Date('2026-12-22T03:00:00.000Z'));
    expect(await ler(PNG)).toEqual(PRONTO);
    expect(await contas()).toEqual([{ dia: '2026-12-21', paginas: 1 }, { dia: '2026-12-22', paginas: 1 }]);
  });

  it('duas leituras ao mesmo tempo, com uma página restante: só uma chama a IA', async () => {
    await mudarLimite(1);
    // Outra conexão segura a tabela (quem só lê passa, quem grava espera) até as duas chegarem à reserva: o cruzamento não depende de sorte.
    const trava = await conectar(urlDono);
    try {
      await trava.query('BEGIN');
      await trava.query('LOCK TABLE vision_daily_pages IN SHARE ROW EXCLUSIVE MODE');
      const uc = montar();
      const ambas = [ler(PNG, { uc }), ler(PNG, { uc })];
      await vi.waitFor(async () => expect(await esperandoTrava()).toBe(2), { timeout: 10_000, interval: 20 });
      await trava.query('COMMIT');
      const r = await Promise.all(ambas);
      expect(r).toContainEqual(PRONTO);
      expect(r).toContainEqual(LIMITE);
      expect(chaves).toHaveLength(1);
      expect(await usadas()).toBe(1);
    } finally {
      await trava.end();
    }
  });

  it('vinte reservas simultâneas, nove páginas de limite e duas por vez: quatro passam', async () => {
    const r = await Promise.all(Array.from({ length: 20 }, () => repo.reservarPaginasVisao(ctxDe(empresa), { paginas: 2, limite: 9, agora: new Date() })));
    expect(r.filter(Boolean)).toHaveLength(4);
    // A primeira reserva do dia também confere o limite.
    expect(await repo.reservarPaginasVisao(ctxDe((await novaEmpresa(2)).id), { paginas: 3, limite: 2, agora: new Date() })).toBeNull();
    expect(await usadas()).toBe(8);
  });

  it('o limite de uma empresa não gasta o da outra', async () => {
    const outra = await novaEmpresa(1);
    await mudarLimite(1);
    await ler(PNG);
    expect(await ler(PNG, { tenant: outra.id, baseId: outra.base })).toEqual(PRONTO);
    expect([await usadas(), await usadas(outra.id)]).toEqual([1, 1]);
  });

  it('PDF com texto é lido aqui mesmo: não chama a IA nem gasta limite, até com a leitura desligada', async () => {
    await mudarLimite(0);
    expect(await ler(pdfComPaginas(2))).toEqual(PRONTO);
    expect(chaves).toEqual([]);
    expect(await contas()).toEqual([]);
  });
});

describe('o que gasta e o que é registrado', () => {
  it('registra as páginas no consumo: imagem 1, PDF as do arquivo', async () => {
    await ler(PNG);
    await ler(pdfComPaginas(3, false));
    expect(await consumo()).toEqual([
      { paginas: 1, tokens_entrada: 50, midia: 'image/png' },
      { paginas: 3, tokens_entrada: 50, midia: 'application/pdf' },
    ]);
    expect(auditados.map((e) => e.tipo)).toEqual(['conhecimento.item_lido_por_ia', 'conhecimento.item_lido_por_ia']);
  });

  it('resposta sem texto foi paga: gasta e entra no consumo', async () => {
    responder = async () => resposta('[SEM_CONTEUDO]');
    expect(await ler(PNG)).toEqual({ status: 'ERRO', erro: MENSAGEM_SEM_TEXTO });
    expect(await usadas()).toBe(1);
    expect(await consumo()).toEqual([{ paginas: 1, tokens_entrada: 50, midia: 'image/png' }]);
    expect(auditados).toEqual([]);
  });

  it('recusa da IA e resposta 200 ilegível também gastam; só a primeira traz o consumo', async () => {
    responder = async () => new Response(JSON.stringify({ choices: [{ message: { refusal: 'não' } }], usage: { prompt_tokens: 9 } }));
    await ler(PNG);
    responder = async () => new Response('não é json');
    await ler(PNG);
    expect(await usadas()).toBe(2);
    expect(await consumo()).toEqual([{ paginas: 1, tokens_entrada: 9, midia: 'image/png' }]);
  });

  it.each([['com texto parcial', 'Começo do documento'], ['sem texto nenhum', '']])('leitura cortada no tamanho máximo %s: erro definitivo, sem guardar o pedaço, e as páginas contam', async (_caso, content) => {
    responder = async () => new Response(JSON.stringify({ choices: [{ finish_reason: 'length', message: { content } }], usage: { prompt_tokens: 900, completion_tokens: 8000 } }));
    // Primeira tentativa: já termina em erro, sem repetir uma leitura paga que seria cortada de novo.
    expect(await ler(pdfComPaginas(30, false), { tentativa: 1 })).toEqual({
      status: 'ERRO',
      erro: 'Este arquivo tem texto demais e a IA não conseguiu ler tudo. Divida o arquivo em partes menores e envie de novo.',
    });
    expect((await dono.query('SELECT conteudo FROM knowledge_items WHERE base_id = $1', [base])).rows).toEqual([{ conteudo: '' }]);
    expect(await usadas()).toBe(30);
    expect(await consumo()).toEqual([{ paginas: 30, tokens_entrada: 900, midia: 'application/pdf' }]);
    expect(auditados).toEqual([]);
  });

  it('leitura que terminou normalmente (finish_reason "stop") segue pronta', async () => {
    responder = async () => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: 'Documento inteiro' } }] }));
    expect(await ler(pdfComPaginas(2, false))).toEqual(PRONTO);
  });

  it.each([400, 401, 429, 500])('erro %i do provedor não foi pago: as páginas voltam', async (status) => {
    responder = async () => resposta('', status);
    expect((await ler(pdfComPaginas(3, false))).status).toBe('ERRO');
    expect(chaves).toHaveLength(1);
    expect(await usadas()).toBe(0);
    expect(await consumo()).toEqual([]);
  });

  it('conexão que nem abriu devolve; prazo estourado não, porque a IA pode ter lido', async () => {
    responder = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); };
    await ler(PNG);
    expect(await usadas()).toBe(0);
    // Vários endereços e nenhum abriu: o Node junta as falhas e usa o código da primeira.
    responder = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new AggregateError([]), { code: 'ETIMEDOUT' }) }); };
    await ler(PNG);
    expect(await usadas()).toBe(0);
    for (const code of ['ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']) {
      responder = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code } }); };
      await ler(PNG);
      expect(await usadas(), code).toBe(0);
    }
    responder = async () => { throw new DOMException('prazo', 'TimeoutError'); };
    await ler(PNG);
    expect(await usadas()).toBe(1);
    // Conexão que abriu e caiu no meio: também pode ter sido lida.
    responder = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } }); };
    await ler(PNG);
    expect(await usadas()).toBe(2);
    expect(await consumo()).toEqual([]);
  });

  it('a devolução vai para o dia da reserva, mesmo depois da meia-noite', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T02:59:00.000Z'));
    responder = async () => { vi.setSystemTime(new Date('2026-12-22T03:01:00.000Z')); return resposta('', 500); };
    await ler(PNG);
    expect(await contas()).toEqual([{ dia: '2026-12-21', paginas: 0 }]);
  });
});
