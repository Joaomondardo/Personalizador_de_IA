import { randomUUID } from 'node:crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { EventoDominio } from '../../../compartilhado/domain/evento';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { EventBus } from '../../../compartilhado/infrastructure/event-bus';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TransacaoPrisma } from '../../../compartilhado/infrastructure/transacao.prisma';
import type { AuditoriaApi, EventoAuditoria } from '../../auditoria/application/api/auditoria.api';
import { EmpresasApiService } from '../../empresas/application/api/empresas-api.service';
import { EmpresaPrismaRepository } from '../../empresas/infrastructure/repositories/empresa.prisma-repository';
import { FilaApiService } from '../../fila/application/api/fila-api.service';
import type { FilaApi } from '../../fila/application/api/fila.api';
import { ErroJobPermanente } from '../../fila/application/api/fila.api';
import { RegistroHandlers } from '../../fila/application/registro-handlers';
import { EnfileirarJobUseCase } from '../../fila/application/use-cases/enfileirar-job.use-case';
import { FilaPrismaRepository } from '../../fila/infrastructure/repositories/fila.prisma-repository';
import type { ChaveEmbedding, ProvedoresApi } from '../../provedores/application/api/provedores.api';
import { ConhecimentoApiService } from '../application/api/conhecimento-api.service';
import type { ArmazenamentoUpload } from '../application/ports/armazenamento-upload.port';
import type { BuscadorLink } from '../application/ports/buscador-link.port';
import type { LeitorImagem } from '../application/ports/leitor-imagem.port';
import type { ExtratorPdf } from '../application/ports/extrator-pdf.port';
import { strToU8, zipSync } from 'fflate';
import { ExtratorOfficeFflate } from '../infrastructure/adapters/extrator-office.fflate';
import { LeituraVisaoService } from '../application/leitura-visao.service';
import { RevisaoService } from '../application/revisao.service';
import { AdicionarDocumentoUseCase } from '../application/use-cases/adicionar-documento.use-case';
import { AdicionarFaqUseCase } from '../application/use-cases/adicionar-faq.use-case';
import { AdicionarLinkUseCase } from '../application/use-cases/adicionar-link.use-case';
import { AlterarArquivamentoBaseUseCase } from '../application/use-cases/alterar-arquivamento-base.use-case';
import { ArquivarItemUseCase } from '../application/use-cases/arquivar-item.use-case';
import { ConsultarEstadoParaTesteUseCase } from '../application/use-cases/consultar-estado-para-teste.use-case';
import { ConsultarVinculosUseCase } from '../application/use-cases/consultar-vinculos.use-case';
import { CriarBaseUseCase } from '../application/use-cases/criar-base.use-case';
import { EditarItemUseCase } from '../application/use-cases/editar-item.use-case';
import { EnfileirarProcessamento } from '../application/use-cases/enfileirar-processamento';
import { ListarBasesUseCase } from '../application/use-cases/listar-bases.use-case';
import { LimparJobFalhadoUseCase } from '../application/use-cases/limpar-job-falhado.use-case';
import { ListarRevisoesUseCase } from '../application/use-cases/listar-revisoes.use-case';
import { ConsultarUsoVisaoUseCase } from '../application/use-cases/consultar-uso-visao.use-case';
import { ObterBaseUseCase } from '../application/use-cases/obter-base.use-case';
import { ProcessarItemUseCase } from '../application/use-cases/processar-item.use-case';
import { ReprocessarItemUseCase } from '../application/use-cases/reprocessar-item.use-case';
import { ErroProcessamento } from '../domain/erros-item';
import { UrlBloqueada } from '../domain/guarda-ssrf';
import { MENSAGEM_SEM_CHAVE, MENSAGEM_SEM_TEXTO } from '../domain/tipos';
import { embeddingDemo } from '../infrastructure/embeddings/embedding-demo';
import { EmbeddingFactoryImpl } from '../infrastructure/embeddings/embedding.factory';
import { RegistroJobsConhecimento } from '../infrastructure/jobs/processar-item.job';
import { ConhecimentoPrismaRepository } from '../infrastructure/repositories/conhecimento.prisma-repository';

const ambienteBase = carregarAmbiente();
const ambiente = { ...ambienteBase, MODO_DEMONSTRACAO: true };
const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const usuarioA = randomUUID();
const usuarioB = randomUUID();
const ctxA = ContextoAcesso.deUsuario({ usuarioId: usuarioA, usuarioNome: 'Gestora A', tenantId: tenantA, papel: 'CLIENTE_GESTOR', requestId: 'teste-conhecimento' });
const ctxB = ContextoAcesso.deUsuario({ usuarioId: usuarioB, usuarioNome: 'Gestor B', tenantId: tenantB, papel: 'CLIENTE_GESTOR', requestId: 'teste-conhecimento' });
const ctxLeitorA = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Leitor A', tenantId: tenantA, papel: 'CLIENTE_LEITOR', requestId: 'teste-conhecimento' });
const ctxUppEmB = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp', tenantId: tenantB, papel: 'UPP', requestId: 'teste-conhecimento' });
const jobCtx = (tenantId: string) => ContextoAcesso.doJob(tenantId, `job-${randomUUID().slice(0, 6)}`);

// Dublês de I/O
const arquivos = new Map<string, Buffer>();
const armazenamento: ArmazenamentoUpload = {
  salvar: async (c) => {
    const nome = `${randomUUID()}.upload`;
    arquivos.set(nome, c);
    return nome;
  },
  ler: async (nome) => {
    const c = arquivos.get(nome);
    if (!c) throw new Error('sem arquivo');
    return Buffer.from(c); // como o disco: cada leitura traz uma cópia nova
  },
  abrir: async (nome) => {
    const c = arquivos.get(nome);
    if (!c) throw new Error('sem arquivo');
    return { tamanho: c.length, async *partes() { yield c; } };
  },
  remover: async (nome) => void arquivos.delete(nome),
};
const extratorPdf: ExtratorPdf = { extrairTexto: async () => ({ texto: 'Texto extraído do PDF de teste.', paginas: 2 }) };
const chamadasVisao: string[] = [];
const leitorImagem: LeitorImagem = { lerTexto: async (_ctx, _c, midia) => { chamadasVisao.push(midia); return { texto: 'Imagem: cardápio com café a R$ 10,00 e pão de queijo a R$ 8,00.', modelo: 'gpt-4o-mini', tokensEntrada: 1200, tokensSaida: 80 }; } };
let comportamentoLink: () => Promise<{ tipoConteudo: 'text/html' | 'text/plain'; corpo: string; urlFinal: string }> = async () => {
  throw new UrlBloqueada('Este endereço não é público, então não podemos ler o conteúdo dele.');
};
const buscadorLink: BuscadorLink = { buscar: () => comportamentoLink() };
let chaveOpenAi: ChaveEmbedding = { modelo: 'demo-hash-v1', chave: null };
const provedores = { obterAtivo: async () => null, chaveParaEmbedding: async () => chaveOpenAi } as unknown as ProvedoresApi;
const auditados: string[] = [];
/** Eventos inteiros, para conferir os campos e que nada do conteúdo vai para a auditoria. */
const eventosAuditados: EventoAuditoria[] = [];
/** Empresa do contexto de cada evento de leitura por IA (a auditoria grava o evento na empresa do contexto). */
const empresasDasLeiturasPorIa = new Map<string, Array<string | null>>();
const auditoria: AuditoriaApi = {
  registrar: async (c, e) => {
    auditados.push(e.tipo);
    eventosAuditados.push(e);
    if (e.tipo === 'conhecimento.item_lido_por_ia' && e.entidadeId) empresasDasLeiturasPorIa.set(e.entidadeId, [...(empresasDasLeiturasPorIa.get(e.entidadeId) ?? []), c.tenantId]);
  },
  listar: async () => ({ itens: [], proximoCursor: null }),
};
const lidosPorIa = (itemId: string) => eventosAuditados.filter((e) => e.tipo === 'conhecimento.item_lido_por_ia' && e.entidadeId === itemId);

let prisma: PrismaService;
let dono: pg.Client;
let motor: pg.Client;
let filaFalha = false;
const eventos: EventoDominio[] = [];

let repo: ConhecimentoPrismaRepository;
let criarBase: CriarBaseUseCase;
let obterBase: ObterBaseUseCase;
let usoVisao: ConsultarUsoVisaoUseCase;
let listarBases: ListarBasesUseCase;
let faq: AdicionarFaqUseCase;
let link: AdicionarLinkUseCase;
let documento: AdicionarDocumentoUseCase;
let editar: EditarItemUseCase;
let arquivarItem: ArquivarItemUseCase;
let reprocessar: ReprocessarItemUseCase;
let arquivamento: AlterarArquivamentoBaseUseCase;
let revisoes: ListarRevisoesUseCase;
let processar: ProcessarItemUseCase;
let api: ConhecimentoApiService;
let registroJobs: RegistroJobsConhecimento;

beforeAll(async () => {
  prisma = new PrismaService(ambiente);
  await prisma.onModuleInit();
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  motor = new pg.Client({ connectionString: process.env.MOTOR_DATABASE_URL });
  await motor.connect();
  for (const [id, nome] of [[tenantA, 'a'], [tenantB, 'b']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [id, `teste-conhecimento-${nome}-${sufixo}`, `Teste conhecimento ${nome}`]);
  }

  const emissor = new EventEmitter2({ wildcard: true, delimiter: '.' });
  const bus = new EventBus(emissor);
  emissor.onAny((_nome, evento) => void eventos.push(evento as EventoDominio));
  const filaReal = new FilaApiService(new EnfileirarJobUseCase(new FilaPrismaRepository(prisma)), new RegistroHandlers(), new FilaPrismaRepository(prisma));
  // Fila que falha depois de aceitar o job: prova que item e revisão voltam atrás juntos.
  const fila: FilaApi = {
    enfileirar: async (c, e, t) => {
      const r = await filaReal.enfileirar(c, e, t);
      if (filaFalha) throw new Error('fila indisponível');
      return r;
    },
    registrar: (tipo, h) => filaReal.registrar(tipo, h),
    limitarTaxa: (c, r) => filaReal.limitarTaxa(c, r),
    existeAtividadeNaConversa: (c, conv, apos, excl) => filaReal.existeAtividadeNaConversa(c, conv, apos, excl),
    cancelarPendentes: (c, f, t) => filaReal.cancelarPendentes(c, f, t),
    resumirFilaDoAgente: (c, f, t) => filaReal.resumirFilaDoAgente(c, f, t),
    existeJobMaisNovoNaConversa: (c, f) => filaReal.existeJobMaisNovoNaConversa(c, f),
    chavesComJobMaisNovoNaConversa: (c, f) => filaReal.chavesComJobMaisNovoNaConversa(c, f),
    lerCampoDoJobEmExecucao: (c, f) => filaReal.lerCampoDoJobEmExecucao(c, f),
    repassarAoJobMaisNovo: (c, f, m) => filaReal.repassarAoJobMaisNovo(c, f, m),
  };

  repo = new ConhecimentoPrismaRepository(prisma);
  const transacao = new TransacaoPrisma(prisma);
  const revisaoService = new RevisaoService(repo, ambiente, bus);
  const processamento = new EnfileirarProcessamento(fila, bus);
  obterBase = new ObterBaseUseCase(repo);
  usoVisao = new ConsultarUsoVisaoUseCase(repo);
  listarBases = new ListarBasesUseCase(repo);
  criarBase = new CriarBaseUseCase(repo, transacao, auditoria, obterBase);
  faq = new AdicionarFaqUseCase(repo, transacao, revisaoService, processamento, auditoria);
  link = new AdicionarLinkUseCase(repo, transacao, revisaoService, processamento, auditoria);
  documento = new AdicionarDocumentoUseCase(repo, armazenamento, ambiente, transacao, revisaoService, processamento, auditoria);
  editar = new EditarItemUseCase(repo, transacao, revisaoService, processamento, auditoria);
  arquivarItem = new ArquivarItemUseCase(repo, transacao, revisaoService, auditoria);
  reprocessar = new ReprocessarItemUseCase(repo, transacao, revisaoService, processamento, auditoria);
  arquivamento = new AlterarArquivamentoBaseUseCase(repo, transacao, bus, auditoria, obterBase);
  revisoes = new ListarRevisoesUseCase(repo);
  const empresas = new EmpresasApiService(new EmpresaPrismaRepository(prisma), {} as never, {} as never);
  const leituraVisao = new LeituraVisaoService(repo, leitorImagem, empresas, transacao, auditoria);
  processar = new ProcessarItemUseCase(repo, armazenamento, extratorPdf, new ExtratorOfficeFflate(), leituraVisao, buscadorLink, new EmbeddingFactoryImpl(provedores), transacao, bus);
  api = new ConhecimentoApiService(new ConsultarVinculosUseCase(repo), new ConsultarEstadoParaTesteUseCase(repo));
  registroJobs = new RegistroJobsConhecimento(fila, repo, processar, bus);
});

afterAll(async () => {
  // Revisões e itens são imutáveis e protegidos por FK RESTRICT: os tenants de teste ficam (nomes únicos).
  await motor?.end();
  await dono?.end();
  await prisma?.onModuleDestroy();
});

/** Tira os jobs deste teste da frente de qualquer worker que esteja de pé: o handler é chamado direto. */
async function segurarJobs(): Promise<void> {
  await dono.query(`UPDATE jobs SET executar_apos = now() + interval '1 day' WHERE tenant_id = ANY($1) AND status = 'PENDENTE'`, [[tenantA, tenantB]]);
}

async function jobsDoItem(itemId: string) {
  return (await dono.query(`SELECT id, tipo, status, prioridade, payload, chave_idempotencia FROM jobs WHERE tenant_id = ANY($1) AND payload->>'itemId' = $2 ORDER BY criado_em`, [[tenantA, tenantB], itemId])).rows;
}

async function processarDireto(tenantId: string, itemId: string, tentativa = 1): Promise<void> {
  const [job] = await jobsDoItem(itemId);
  await processar.executar(jobCtx(tenantId), job.payload as Record<string, unknown>, tentativa);
}

const BUSCA_CONTRATO = `
  SELECT c.texto, i.tipo, i.titulo, i.origem, i.pergunta, r.numero AS revisao,
         1 - (c.embedding <=> $1::vector) AS similaridade
  FROM public.knowledge_chunks c
  JOIN public.knowledge_items i ON i.id = c.item_id AND i.status = 'PRONTO'
  JOIN public.knowledge_revision_items ri ON ri.item_id = i.id
  JOIN public.knowledge_revisions r ON r.id = ri.revisao_id
  WHERE c.tenant_id = $2 AND r.tenant_id = $2 AND ri.revisao_id = ANY($3::uuid[])
    AND c.embedding IS NOT NULL
  ORDER BY c.embedding <=> $1::vector
  LIMIT 4`;

/** A consulta do motor (contrato/README.md, seção 2), executada com o papel motor_app. */
async function buscarComoMotor(pergunta: string, tenantId: string, revisaoIds: string[]) {
  const vetor = `[${embeddingDemo(pergunta).join(',')}]`;
  return (await motor.query(BUSCA_CONTRATO, [vetor, tenantId, revisaoIds])).rows as Array<{ texto: string; tipo: string; pergunta: string; revisao: number; similaridade: number }>;
}

describe('conhecimento (Postgres real)', () => {
  let baseId: string;
  let faqHorario: { itemId: string; logico: string; revisaoId: string };
  let faqPix: { itemId: string; revisaoId: string };

  it('cria a base vazia, sem revisão e sem itens', async () => {
    const base = await criarBase.executar(ctxA, { nome: `Base ${sufixo}`, descricao: 'Perguntas frequentes', tipo: 'FAQ' });
    baseId = base.id;
    expect(base).toMatchObject({ nome: `Base ${sufixo}`, tipo: 'FAQ', revisaoAtualId: null, numeroRevisao: null, quantidadeItens: 0, disponibilidade: 'vazia', itens: [] });
    expect(await api.estadoParaTeste(ctxA, base.id)).toEqual({ baseId: base.id, arquivada: false, revisaoAtualId: null, modeloEmbedding: null, itens: { prontos: 0, processando: 0, comErro: 0 } });
    expect(auditados).toContain('conhecimento.base_criada');
  });

  it('FAQ: item PROCESSANDO, revisão 1 com o modelo de demonstração, job criado na MESMA transação e evento pós-commit', async () => {
    eventos.length = 0;
    const r = await faq.executar(ctxA, baseId, { pergunta: 'Qual o horário de funcionamento da loja?', resposta: 'Abrimos de segunda a sexta, das 9h às 18h.' });
    await segurarJobs();
    faqHorario = { itemId: r.item.id, logico: r.item.itemLogicoId, revisaoId: r.revisao.id };
    expect(r.item).toMatchObject({ tipo: 'FAQ', status: 'PROCESSANDO', erro: null });
    expect(r.revisao.numero).toBe(1);

    const [rev] = (await dono.query('SELECT numero, modelo_embedding, resumo, autor_id FROM knowledge_revisions WHERE id = $1', [r.revisao.id])).rows;
    expect(rev).toMatchObject({ numero: 1, modelo_embedding: 'demo-hash-v1', autor_id: usuarioA });
    expect(rev.resumo).toContain('Item adicionado');

    const jobs = await jobsDoItem(r.item.id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ tipo: 'conhecimento.processar_item', prioridade: 5 });
    expect(jobs[0].payload).toMatchObject({ baseId, itemId: r.item.id, modelo: 'demo-hash-v1' });

    const nomes = eventos.map((e) => e.nome);
    expect(nomes).toContain('conhecimento.base_revisada');
    expect(nomes).toContain('item.status');
    const revisada = eventos.find((e) => e.nome === 'conhecimento.base_revisada')!;
    expect(revisada.tenantId).toBe(tenantA);
    expect(revisada.dados).toMatchObject({ baseId, revisaoId: r.revisao.id, numero: 1, motivo: 'ITEM_ADICIONADO', arquivada: false });
  });

  it('processar o job grava os trechos com embedding, marca PRONTO e publica item.status', async () => {
    eventos.length = 0;
    await processarDireto(tenantA, faqHorario.itemId);
    const [item] = (await dono.query('SELECT status, erro FROM knowledge_items WHERE id = $1', [faqHorario.itemId])).rows;
    expect(item).toMatchObject({ status: 'PRONTO', erro: null });
    const chunks = (await dono.query('SELECT ordem, texto, embedding IS NOT NULL AS tem FROM knowledge_chunks WHERE item_id = $1', [faqHorario.itemId])).rows;
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({ ordem: 0, tem: true });
    expect(chunks[0].texto).toContain('Qual o horário');
    const status = eventos.find((e) => e.nome === 'item.status')!;
    expect(status.tenantId).toBe(tenantA);
    expect(status.dados).toEqual({ baseId, itemId: faqHorario.itemId, status: 'PRONTO', erro: null });
    // Reexecutar (lease vencido, queda) não duplica trechos nem quebra.
    await processarDireto(tenantA, faqHorario.itemId, 2);
    expect((await dono.query('SELECT count(*)::int AS n FROM knowledge_chunks WHERE item_id = $1', [faqHorario.itemId])).rows[0].n).toBe(1);
  });

  it('a consulta do contrato (como motor_app) devolve o trecho certo para a revisão certa', async () => {
    const resultado = await buscarComoMotor('horário funcionamento', tenantA, [faqHorario.revisaoId]);
    expect(resultado).toHaveLength(1);
    expect(resultado[0]).toMatchObject({ tipo: 'FAQ', revisao: 1, pergunta: 'Qual o horário de funcionamento da loja?' });
    expect(resultado[0]!.similaridade).toBeGreaterThan(0.2);
  });

  it('nova revisão por item: a anterior fica intacta e a consulta não mistura revisões', async () => {
    const r = await faq.executar(ctxA, baseId, { pergunta: 'Vocês aceitam Pix?', resposta: 'Sim, com aprovação imediata.' });
    await segurarJobs();
    faqPix = { itemId: r.item.id, revisaoId: r.revisao.id };
    await processarDireto(tenantA, r.item.id);
    expect(r.revisao.numero).toBe(2);

    const itensRev = async (id: string) => (await dono.query('SELECT item_id FROM knowledge_revision_items WHERE revisao_id = $1', [id])).rows.map((x) => x.item_id as string);
    expect((await itensRev(faqHorario.revisaoId)).sort()).toEqual([faqHorario.itemId]);
    expect((await itensRev(faqPix.revisaoId)).sort()).toEqual([faqHorario.itemId, faqPix.itemId].sort());

    // Pix só existe na revisão 2.
    expect((await buscarComoMotor('aceitam Pix', tenantA, [faqHorario.revisaoId])).filter((x) => x.pergunta.includes('Pix'))).toHaveLength(0);
    const naDois = await buscarComoMotor('aceitam Pix', tenantA, [faqPix.revisaoId]);
    expect(naDois[0]).toMatchObject({ pergunta: 'Vocês aceitam Pix?', revisao: 2 });
    expect(naDois[0]!.similaridade).toBeGreaterThan(0.2);
  });

  it('a consulta NÃO devolve item de outra empresa, mesmo com o id da revisão certa', async () => {
    expect(await buscarComoMotor('horário funcionamento', tenantB, [faqHorario.revisaoId, faqPix.revisaoId])).toEqual([]);
  });

  it('editar FAQ cria OUTRO item com o mesmo itemLogicoId; a revisão anterior continua devolvendo o texto antigo', async () => {
    const r = await editar.executar(ctxA, baseId, faqHorario.itemId, { pergunta: 'Qual o horário da loja?', resposta: 'Agora abrimos também aos sábados, das 9h às 13h.' });
    await segurarJobs();
    expect(r.item.id).not.toBe(faqHorario.itemId);
    expect(r.item.itemLogicoId).toBe(faqHorario.logico);
    expect(r.revisao.numero).toBe(3);
    await processarDireto(tenantA, r.item.id);

    const novo = await buscarComoMotor('horário loja sábados', tenantA, [r.revisao.id]);
    expect(novo[0]).toMatchObject({ pergunta: 'Qual o horário da loja?', revisao: 3 });
    expect(novo.filter((x) => x.pergunta.includes('funcionamento'))).toHaveLength(0);
    // Revisão 1 segue com o texto antigo, os trechos antigos e o item antigo PRONTO.
    const antigo = await buscarComoMotor('horário funcionamento', tenantA, [faqHorario.revisaoId]);
    expect(antigo[0]).toMatchObject({ pergunta: 'Qual o horário de funcionamento da loja?', revisao: 1 });
    expect((await dono.query('SELECT status FROM knowledge_items WHERE id = $1', [faqHorario.itemId])).rows[0].status).toBe('PRONTO');
  });

  it('editar versão antiga do item ou item inexistente é recusado', async () => {
    await expect(editar.executar(ctxA, baseId, faqHorario.itemId, { pergunta: 'x', resposta: 'y' })).rejects.toMatchObject({ status: 409, codigo: 'ITEM_DESATUALIZADO' });
    await expect(editar.executar(ctxA, baseId, randomUUID(), { pergunta: 'x', resposta: 'y' })).rejects.toMatchObject({ status: 404 });
  });

  it('arquivar item gera revisão sem ele e a anterior continua íntegra', async () => {
    const antes = await obterBase.executar(ctxA, baseId);
    const r = await arquivarItem.executar(ctxA, baseId, faqPix.itemId);
    expect(r.revisao.numero).toBe(4);
    const depois = await obterBase.executar(ctxA, baseId);
    expect(depois.numeroRevisao).toBe(4);
    expect(depois.itens.map((i) => i.id)).not.toContain(faqPix.itemId);
    expect(depois.itens).toHaveLength(antes.itens.length - 1);
    // Nada foi apagado: a revisão 2 ainda tem os dois itens e os trechos do Pix continuam lá.
    expect((await dono.query('SELECT count(*)::int AS n FROM knowledge_revision_items WHERE revisao_id = $1', [faqPix.revisaoId])).rows[0].n).toBe(2);
    expect((await buscarComoMotor('aceitam Pix', tenantA, [faqPix.revisaoId]))[0]).toMatchObject({ pergunta: 'Vocês aceitam Pix?' });
    expect((await buscarComoMotor('aceitam Pix', tenantA, [r.revisao.id])).filter((x) => x.pergunta.includes('Pix'))).toHaveLength(0);
    await expect(arquivarItem.executar(ctxA, baseId, faqPix.itemId)).rejects.toMatchObject({ status: 409, codigo: 'ITEM_ARQUIVADO' });
  });

  it('histórico de revisões: número, resumo, autor, modelo e quantidade de itens', async () => {
    const historico = await revisoes.executar(ctxA, baseId);
    expect(historico.map((r) => r.numero)).toEqual([4, 3, 2, 1]);
    expect(historico[0]).toMatchObject({ atual: true, autorId: usuarioA, autorNome: 'Gestora A', modeloEmbedding: 'demo-hash-v1', quantidadeItens: 1 });
    expect(historico[0]!.resumo).toContain('Item arquivado');
    expect(historico.slice(1).every((r) => !r.atual)).toBe(true);
    expect(historico.map((r) => r.quantidadeItens)).toEqual([1, 2, 2, 1]);
  });

  it('revisões, itens de revisão, trechos e itens não podem ser alterados nem apagados pelo painel_app', async () => {
    const tentar = (sql: string) => prisma.comContexto(ctxA, (tx) => tx.$executeRawUnsafe(sql));
    await expect(tentar(`UPDATE knowledge_revisions SET resumo = 'adulterado' WHERE base_id = '${baseId}'`)).rejects.toThrow();
    await expect(tentar(`DELETE FROM knowledge_revisions WHERE base_id = '${baseId}'`)).rejects.toThrow();
    await expect(tentar(`UPDATE knowledge_revision_items SET item_id = item_id WHERE tenant_id = '${tenantA}'`)).rejects.toThrow();
    await expect(tentar(`DELETE FROM knowledge_revision_items WHERE tenant_id = '${tenantA}'`)).rejects.toThrow();
    await expect(tentar(`DELETE FROM knowledge_chunks WHERE tenant_id = '${tenantA}'`)).rejects.toThrow();
    await expect(tentar(`DELETE FROM knowledge_items WHERE tenant_id = '${tenantA}'`)).rejects.toThrow();
    // O trigger também barra o dono do esquema.
    await expect(dono.query(`UPDATE knowledge_revisions SET resumo = 'x' WHERE base_id = $1`, [baseId])).rejects.toThrow(/imutavel/);
  });

  it('se a fila falhar, o item e a revisão não ficam registrados (nenhum item órfão)', async () => {
    const antes = await obterBase.executar(ctxA, baseId);
    filaFalha = true;
    await expect(faq.executar(ctxA, baseId, { pergunta: 'Pergunta fantasma?', resposta: 'Resposta fantasma.' })).rejects.toThrow('fila indisponível');
    filaFalha = false;
    const depois = await obterBase.executar(ctxA, baseId);
    expect(depois.numeroRevisao).toBe(antes.numeroRevisao);
    expect(depois.itens).toHaveLength(antes.itens.length);
    expect((await dono.query(`SELECT count(*)::int AS n FROM knowledge_items WHERE base_id = $1 AND titulo = 'Pergunta fantasma?'`, [baseId])).rows[0].n).toBe(0);
    expect((await dono.query(`SELECT count(*)::int AS n FROM jobs WHERE tenant_id = $1 AND payload->>'baseId' = $2 AND payload->>'itemId' NOT IN (SELECT id::text FROM knowledge_items)`, [tenantA, baseId])).rows[0].n).toBe(0);
  });

  it('criações concorrentes na mesma base geram revisões 1..N sem repetir número', async () => {
    const base = await criarBase.executar(ctxA, { nome: `Concorrente ${sufixo}`, descricao: '', tipo: 'FAQ' });
    const resultados = await Promise.all(Array.from({ length: 6 }, (_, i) => faq.executar(ctxA, base.id, { pergunta: `Pergunta ${i}?`, resposta: `Resposta ${i}.` })));
    await segurarJobs();
    expect(resultados.map((r) => r.revisao.numero).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    const historico = await revisoes.executar(ctxA, base.id);
    expect(historico.map((r) => r.quantidadeItens).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    await arquivamento.arquivar(ctxA, base.id);
  });
});

describe('isolamento entre empresas e papéis', () => {
  let baseA: string;
  let revisaoA: string;

  beforeAll(async () => {
    const base = await criarBase.executar(ctxA, { nome: `Isolada ${sufixo}`, descricao: 'Só da empresa A', tipo: 'MISTA' });
    baseA = base.id;
    revisaoA = (await faq.executar(ctxA, baseA, { pergunta: 'Pergunta da A?', resposta: 'Resposta da A.' })).revisao.id;
    await segurarJobs();
  });

  it('a conta Upp, sem o contexto fechado numa empresa, recebe 403 em toda escrita e não acha base de cliente', async () => {
    await expect(obterBase.executar(ctxUppEmB, baseA)).rejects.toMatchObject({ status: 404 }); // a leitura é barrada na rota (@SomenteCliente); aqui nem é da empresa
    await expect(faq.executar(ctxUppEmB, baseA, { pergunta: 'x', resposta: 'y' })).rejects.toMatchObject({ status: 403 });
    await expect(arquivamento.arquivar(ctxUppEmB, baseA)).rejects.toMatchObject({ status: 403 });
    await expect(criarBase.executar(ctxUppEmB, { nome: `Da Upp ${sufixo}`, descricao: '', tipo: 'FAQ' })).rejects.toMatchObject({ status: 403 });
  });

  it('outra empresa não vê, não lê, não altera nem lista a base (404)', async () => {
    for (const ctx of [ctxB]) {
      await expect(obterBase.executar(ctx, baseA)).rejects.toMatchObject({ status: 404, codigo: 'BASE_NAO_ENCONTRADA' });
      await expect(faq.executar(ctx, baseA, { pergunta: 'x', resposta: 'y' })).rejects.toMatchObject({ status: 404 });
      await expect(arquivamento.arquivar(ctx, baseA)).rejects.toMatchObject({ status: 404 });
      await expect(revisoes.executar(ctx, baseA)).rejects.toMatchObject({ status: 404 });
      expect((await listarBases.executar(ctx, { arquivadas: true })).map((b) => b.id)).not.toContain(baseA);
    }
  });

  it('a Api pública trata base e revisão de outra empresa como inexistentes', async () => {
    const [v] = await api.validarRevisoes(ctxB, [{ baseId: baseA, revisaoId: revisaoA }]);
    expect(v).toMatchObject({ valido: false, baseExiste: false, motivo: 'BASE_INEXISTENTE' });
    expect(await api.revisoesDoRascunho(ctxB, [{ baseId: baseA, revisaoId: revisaoA }])).toEqual([]);
    expect((await api.listarParaSelecao(ctxB)).map((c) => c.baseId)).not.toContain(baseA);
    // Testar base: base de outra empresa ou id inventado = 404, igual a inexistente.
    await expect(api.estadoParaTeste(ctxB, baseA)).rejects.toMatchObject({ status: 404, codigo: 'BASE_NAO_ENCONTRADA' });
    await expect(api.estadoParaTeste(ctxB, randomUUID())).rejects.toMatchObject({ status: 404 });
  });

  it('leitor só lê: qualquer escrita é recusada [título legado: não há conta leitora no produto hoje]', async () => {
    expect((await obterBase.executar(ctxLeitorA, baseA)).id).toBe(baseA);
    await expect(criarBase.executar(ctxLeitorA, { nome: 'x', descricao: '', tipo: 'FAQ' })).rejects.toMatchObject({ status: 403 });
    await expect(faq.executar(ctxLeitorA, baseA, { pergunta: 'x', resposta: 'y' })).rejects.toMatchObject({ status: 403 });
    await expect(arquivamento.arquivar(ctxLeitorA, baseA)).rejects.toMatchObject({ status: 403 });
  });

  it('listar filtra por nome, tipo e arquivadas, com disponibilidade e tamanho', async () => {
    const todas = await listarBases.executar(ctxA, { busca: `Isolada ${sufixo}`, arquivadas: false });
    expect(todas).toHaveLength(1);
    expect(todas[0]).toMatchObject({ id: baseA, quantidadeItens: 1, itensProcessando: 1, disponibilidade: 'processando' });
    expect(todas[0]!.tamanhoBytes).toBeGreaterThan(0);
    expect(await listarBases.executar(ctxA, { busca: `Isolada ${sufixo}`, tipo: 'FAQ', arquivadas: false })).toHaveLength(0);
    expect(await listarBases.executar(ctxA, { busca: `Isolada ${sufixo}`, tipo: 'MISTA', arquivadas: false })).toHaveLength(1);
    expect(await listarBases.executar(ctxA, { busca: '100%_não-existe', arquivadas: false })).toHaveLength(0);
  });
});

describe('arquivar e restaurar a base', () => {
  it('arquiva (evento com revisaoId nulo), impede itens e vínculos, restaura e preserva tudo', async () => {
    const base = await criarBase.executar(ctxA, { nome: `Ciclo ${sufixo}`, descricao: '', tipo: 'FAQ' });
    const r = await faq.executar(ctxA, base.id, { pergunta: 'Existe garantia?', resposta: 'Sim, de 90 dias.' });
    await segurarJobs();
    await processarDireto(tenantA, r.item.id);
    expect((await obterBase.executar(ctxA, base.id)).disponibilidade).toBe('disponivel');
    expect((await api.listarParaSelecao(ctxA, { busca: `Ciclo ${sufixo}` })).map((c) => c.baseId)).toEqual([base.id]);

    eventos.length = 0;
    const arquivada = await arquivamento.arquivar(ctxA, base.id);
    expect(arquivada).toMatchObject({ disponibilidade: 'arquivada', quantidadeItens: 1 });
    // Testar base: base arquivada da própria empresa é devolvida, marcada, com a contagem de itens por situação.
    expect(await api.estadoParaTeste(ctxA, base.id)).toEqual({ baseId: base.id, arquivada: true, revisaoAtualId: r.revisao.id, modeloEmbedding: 'demo-hash-v1', itens: { prontos: 1, processando: 0, comErro: 0 } });
    expect(arquivada.arquivadaEm).toBeInstanceOf(Date);
    expect(eventos.find((e) => e.nome === 'conhecimento.base_revisada')!.dados).toMatchObject({ baseId: base.id, revisaoId: null, numero: 1, motivo: 'BASE_ARQUIVADA', arquivada: true });
    await arquivamento.arquivar(ctxA, base.id); // repetir não faz nada
    expect(eventos.filter((e) => e.nome === 'conhecimento.base_revisada')).toHaveLength(1);

    await expect(faq.executar(ctxA, base.id, { pergunta: 'x', resposta: 'y' })).rejects.toMatchObject({ status: 409, codigo: 'BASE_ARQUIVADA' });
    const [v] = await api.validarRevisoes(ctxA, [{ baseId: base.id, revisaoId: r.revisao.id }]);
    expect(v).toMatchObject({ valido: false, baseExiste: true, baseArquivada: true, revisaoPertenceABase: true, motivo: 'BASE_ARQUIVADA' });
    expect(await api.listarParaSelecao(ctxA, { busca: `Ciclo ${sufixo}` })).toEqual([]);
    // O conteúdo arquivado continua consultável pela revisão (agente já publicado não muda).
    expect((await buscarComoMotor('garantia', tenantA, [r.revisao.id]))[0]).toMatchObject({ pergunta: 'Existe garantia?' });
    expect(await listarBases.executar(ctxA, { busca: `Ciclo ${sufixo}`, arquivadas: false })).toEqual([]);
    expect((await listarBases.executar(ctxA, { busca: `Ciclo ${sufixo}`, arquivadas: true })).map((b) => b.id)).toEqual([base.id]);

    eventos.length = 0;
    const restaurada = await arquivamento.restaurar(ctxA, base.id);
    expect(restaurada).toMatchObject({ arquivadaEm: null, disponibilidade: 'disponivel' });
    expect(eventos.find((e) => e.nome === 'conhecimento.base_revisada')!.dados).toMatchObject({ revisaoId: r.revisao.id, motivo: 'BASE_RESTAURADA', arquivada: false });
    const [ok] = await api.validarRevisoes(ctxA, [{ baseId: base.id, revisaoId: r.revisao.id }]);
    expect(ok).toMatchObject({ valido: true, motivo: null });
  });

  it('validarRevisoes e revisoesDoRascunho: revisão de outra base, inexistente e desatualizada', async () => {
    const b1 = await criarBase.executar(ctxA, { nome: `V1 ${sufixo}`, descricao: '', tipo: 'FAQ' });
    const b2 = await criarBase.executar(ctxA, { nome: `V2 ${sufixo}`, descricao: '', tipo: 'FAQ' });
    const r1 = await faq.executar(ctxA, b1.id, { pergunta: 'Um?', resposta: 'Um.' });
    const r2 = await faq.executar(ctxA, b2.id, { pergunta: 'Dois?', resposta: 'Dois.' });
    const r1b = await faq.executar(ctxA, b1.id, { pergunta: 'Três?', resposta: 'Três.' });
    await segurarJobs();
    const resultado = await api.validarRevisoes(ctxA, [
      { baseId: b1.id, revisaoId: r1.revisao.id },
      { baseId: b1.id, revisaoId: r2.revisao.id },
      { baseId: b1.id, revisaoId: randomUUID() },
      { baseId: randomUUID(), revisaoId: r1.revisao.id },
    ]);
    expect(resultado.map((x) => x.motivo)).toEqual([null, 'REVISAO_DE_OUTRA_BASE', 'REVISAO_INEXISTENTE', 'BASE_INEXISTENTE']);
    expect(resultado.map((x) => x.valido)).toEqual([true, false, false, false]);

    const dados = await api.revisoesDoRascunho(ctxA, [
      { baseId: b1.id, revisaoId: r1.revisao.id },
      { baseId: b1.id, revisaoId: r2.revisao.id },
    ]);
    expect(dados).toEqual([
      { baseId: b1.id, baseNome: `V1 ${sufixo}`, revisaoId: r1.revisao.id, numero: 1, modeloEmbedding: 'demo-hash-v1', baseArquivada: false, revisaoAtualId: r1b.revisao.id, desatualizada: true },
    ]);
  });
});

describe('processamento: erros, reprocessamento e órfãos', () => {
  let baseId: string;

  beforeAll(async () => {
    baseId = (await criarBase.executar(ctxA, { nome: `Erros ${sufixo}`, descricao: '', tipo: 'MISTA' })).id;
  });

  it('link bloqueado pela guarda SSRF: item ERRO com motivo, job falha de vez, sem nova revisão ao reprocessar', async () => {
    comportamentoLink = async () => {
      throw new UrlBloqueada('Este endereço não é público, então não podemos ler o conteúdo dele.');
    };
    const r = await link.executar(ctxA, baseId, { url: 'https://exemplo.com/pagina' });
    await segurarJobs();
    eventos.length = 0;
    await expect(processarDireto(tenantA, r.item.id)).rejects.toBeInstanceOf(ErroJobPermanente);
    const [item] = (await dono.query('SELECT status, erro FROM knowledge_items WHERE id = $1', [r.item.id])).rows;
    expect(item).toEqual({ status: 'ERRO', erro: 'Este endereço não é público, então não podemos ler o conteúdo dele.' });
    expect(eventos.find((e) => e.nome === 'item.status')!.dados).toMatchObject({ status: 'ERRO', erro: item.erro });
    expect((await dono.query('SELECT count(*)::int AS n FROM knowledge_chunks WHERE item_id = $1', [r.item.id])).rows[0].n).toBe(0);

    // Reprocessar: volta a PROCESSANDO, novo job com outra chave, nenhuma revisão nova, nenhum evento de revisão.
    eventos.length = 0;
    const antes = (await obterBase.executar(ctxA, baseId)).numeroRevisao;
    const reaberto = await reprocessar.executar(ctxA, baseId, r.item.id);
    await segurarJobs();
    expect(reaberto).toMatchObject({ status: 'PROCESSANDO', erro: null });
    expect(reaberto).not.toHaveProperty('conteudo');
    expect((await obterBase.executar(ctxA, baseId)).numeroRevisao).toBe(antes);
    expect(eventos.some((e) => e.nome === 'conhecimento.base_revisada')).toBe(false);
    const jobs = await jobsDoItem(r.item.id);
    expect(jobs).toHaveLength(2);
    expect(jobs[0].chave_idempotencia).not.toBe(jobs[1].chave_idempotencia);
    await expect(reprocessar.executar(ctxA, baseId, r.item.id)).rejects.toMatchObject({ codigo: 'ITEM_SEM_ERRO' });
  });

  it('erro transitório repete pela fila e só vira ERRO na última tentativa', async () => {
    comportamentoLink = async () => {
      throw new ErroProcessamento('Não foi possível abrir o link agora.', true);
    };
    const r = await link.executar(ctxA, baseId, { url: 'https://exemplo.com/instavel' });
    await segurarJobs();
    const erro = await processarDireto(tenantA, r.item.id, 1).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroProcessamento); // erro comum: a fila agenda nova tentativa
    expect(erro).not.toBeInstanceOf(ErroJobPermanente);
    expect((await dono.query('SELECT status FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0].status).toBe('PROCESSANDO');
    await expect(processarDireto(tenantA, r.item.id, 5)).rejects.toBeInstanceOf(ErroJobPermanente);
    expect((await dono.query('SELECT status, erro FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0]).toMatchObject({ status: 'ERRO', erro: 'Não foi possível abrir o link agora.' });
  });

  it('link com HTML: guarda o texto sem scripts, divide em trechos e fica PRONTO', async () => {
    comportamentoLink = async () => ({
      tipoConteudo: 'text/html',
      urlFinal: 'https://exemplo.com/politica',
      corpo: '<html><head><title>Política</title><script>segredo()</script></head><body><h1>Trocas</h1><p>Aceitamos trocas em até trinta dias após o recebimento.</p></body></html>',
    });
    const r = await link.executar(ctxA, baseId, { url: 'https://exemplo.com/politica', titulo: 'Política de trocas' });
    expect(r.item).toMatchObject({ tipo: 'LINK', titulo: 'Política de trocas', origem: 'https://exemplo.com/politica' });
    await segurarJobs();
    await processarDireto(tenantA, r.item.id);
    const [item] = (await dono.query('SELECT status, conteudo, tamanho_bytes FROM knowledge_items WHERE id = $1', [r.item.id])).rows;
    expect(item.status).toBe('PRONTO');
    expect(item.conteudo).toContain('Aceitamos trocas');
    expect(item.conteudo).not.toContain('segredo');
    expect(item.tamanho_bytes).toBeGreaterThan(0);
    const resultado = await buscarComoMotor('trocas trinta dias', tenantA, [r.revisao.id]);
    expect(resultado[0]).toMatchObject({ tipo: 'LINK' });
  });

  it('link com endereço local é recusado já no cadastro, sem criar item nem revisão', async () => {
    const antes = (await obterBase.executar(ctxA, baseId)).numeroRevisao;
    await expect(link.executar(ctxA, baseId, { url: 'http://127.0.0.1:3101/saude' })).rejects.toMatchObject({ codigo: 'LINK_INVALIDO', status: 400 });
    await expect(link.executar(ctxA, baseId, { url: 'file:///etc/passwd' })).rejects.toMatchObject({ codigo: 'LINK_INVALIDO' });
    expect((await obterBase.executar(ctxA, baseId)).numeroRevisao).toBe(antes);
  });

  it('documento TXT: extrai, guarda o texto, apaga o arquivo temporário e fica PRONTO', async () => {
    const texto = 'Política de privacidade. '.repeat(40) + 'Seus dados ficam guardados por cinco anos.';
    const r = await documento.executar(ctxA, baseId, { nomeOriginal: Buffer.from('Política.txt', 'utf8').toString('latin1'), conteudo: Buffer.from(texto, 'utf8') });
    await segurarJobs();
    expect(r.item).toMatchObject({ tipo: 'DOCUMENTO', titulo: 'Política.txt', status: 'PROCESSANDO', tamanhoBytes: Buffer.byteLength(texto) });
    const [job] = await jobsDoItem(r.item.id);
    expect(arquivos.has(job.payload.arquivo)).toBe(true);
    await processarDireto(tenantA, r.item.id);
    expect(arquivos.has(job.payload.arquivo)).toBe(false);
    expect((await dono.query('SELECT status FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0].status).toBe('PRONTO');
    expect((await dono.query('SELECT count(*)::int AS n FROM knowledge_chunks WHERE item_id = $1', [r.item.id])).rows[0].n).toBeGreaterThan(2);
  });

  it('MD, CSV, JSON, YAML, RTF e SVG chegam a PRONTO com o texto certo', async () => {
    const casos: Array<[string, string, string]> = [
      ['guia.md', '# Troca\nPrazo de 7 dias.', 'Prazo de 7 dias.'],
      ['precos.csv', 'produto,preco\ncafe,10', 'cafe,10'],
      ['config.json', '{"horario":"8h as 18h"}', '8h as 18h'],
      ['regras.yaml', 'horario: 8h as 18h', '8h as 18h'],
      ['politica.rtf', String.raw`{\rtf1{\fonttbl{\f0 Arial;}}\pard Reembolso em 5 dias\par}`, 'Reembolso em 5 dias'],
      ['mapa.svg', '<svg><title>Loja Centro</title><text>Aberta aos sabados</text></svg>', 'Aberta aos sabados'],
    ];
    for (const [nome, conteudo, esperado] of casos) {
      const r = await documento.executar(ctxA, baseId, { nomeOriginal: nome, conteudo: Buffer.from(conteudo, 'utf8') });
      await segurarJobs();
      await processarDireto(tenantA, r.item.id);
      const linha = (await dono.query('SELECT status, conteudo FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0];
      expect(linha, nome).toMatchObject({ status: 'PRONTO' });
      expect(linha.conteudo, nome).toContain(esperado);
      if (nome.endsWith('.rtf')) expect(linha.conteudo).not.toContain('Arial');
    }
  });

  it('DOCX, PPTX, XLSX, ODS, EPUB e CSV do Excel (Windows-1252) chegam a PRONTO com o texto certo', async () => {
    const z = (arq: Record<string, string>) => Buffer.from(zipSync(Object.fromEntries(Object.entries(arq).map(([k, v]) => [k, strToU8(v)]))));
    const casos: Array<[string, Buffer, string]> = [
      ['contrato.docx', z({ 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>Cancelamento em 30 dias</w:t></w:r></w:p></w:body></w:document>' }), 'Cancelamento em 30 dias'],
      ['apresentacao.pptx', z({ 'ppt/slides/slide1.xml': '<p:sld><a:p><a:r><a:t>Plano Premium</a:t></a:r></a:p></p:sld>' }), 'Plano Premium'],
      ['precos.xlsx', z({
        'xl/workbook.xml': '<workbook><sheets><sheet name="Preços" sheetId="1" r:id="rId1"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
        'xl/sharedStrings.xml': '<sst><si><t>Café</t></si></sst>',
        'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row><c t="s"><v>0</v></c><c><v>10</v></c></row></sheetData></worksheet>',
      }), 'Café | 10'],
      ['tabela.ods', z({ 'content.xml': '<office:document-content><table:table table:name="Horários"><table:table-row><table:table-cell><text:p>Sábado</text:p></table:table-cell><table:table-cell><text:p>8h</text:p></table:table-cell></table:table-row></table:table></office:document-content>' }), 'Sábado | 8h'],
      ['livro.epub', z({ 'META-INF/container.xml': '<c><rootfile full-path="o.opf"/></c>', 'o.opf': '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>', 'a.xhtml': '<html><body><p>Capítulo um</p></body></html>' }), 'Capítulo um'],
      ['excel.csv', Buffer.from('produto;preço\ncafé;10\n', 'latin1'), 'café;10'],
    ];
    for (const [nome, conteudo, esperado] of casos) {
      const r = await documento.executar(ctxA, baseId, { nomeOriginal: nome, conteudo });
      await segurarJobs();
      await processarDireto(tenantA, r.item.id);
      const linha = (await dono.query('SELECT status, conteudo, erro FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0];
      expect(linha, `${nome}: ${linha?.erro}`).toMatchObject({ status: 'PRONTO' });
      expect(linha.conteudo, nome).toContain(esperado);
    }
  });

  it('PNG e JPG são lidos pelo modelo de visão; reprocessar não chama o provedor de novo', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    chamadasVisao.length = 0;
    for (const [nome, conteudo] of [['cardapio.png', png], ['foto.JPG', jpg]] as const) {
      const r = await documento.executar(ctxA, baseId, { nomeOriginal: nome, conteudo });
      await segurarJobs();
      await processarDireto(tenantA, r.item.id);
      const linha = (await dono.query('SELECT status, conteudo FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0];
      expect(linha, nome).toMatchObject({ status: 'PRONTO' });
      expect(linha.conteudo).toContain('pão de queijo');
    }
    expect(chamadasVisao).toEqual(['image/png', 'image/jpeg']);
  });

  it('PDF escaneado (extrator sem texto) cai no modelo de visão', async () => {
    const pdf = Buffer.from('%PDF-1.4\n...');
    const semTexto = vi.spyOn(extratorPdf, 'extrairTexto').mockResolvedValueOnce({ texto: '', paginas: 2 });
    chamadasVisao.length = 0;
    const r = await documento.executar(ctxA, baseId, { nomeOriginal: 'escaneado.pdf', conteudo: pdf });
    await segurarJobs();
    await processarDireto(tenantA, r.item.id);
    semTexto.mockRestore();
    expect(chamadasVisao).toEqual(['application/pdf']);
    expect((await dono.query('SELECT status FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0].status).toBe('PRONTO');
  });

  it('PDF corrompido ou protegido não chama o provedor de visão', async () => {
    const quebrado = vi.spyOn(extratorPdf, 'extrairTexto').mockRejectedValueOnce(new ErroProcessamento('Não foi possível ler este PDF. Ele pode estar corrompido ou protegido por senha.'));
    chamadasVisao.length = 0;
    const r = await documento.executar(ctxA, baseId, { nomeOriginal: 'quebrado.pdf', conteudo: Buffer.from('%PDF-1.4\nlixo') });
    await segurarJobs();
    await processarDireto(tenantA, r.item.id).catch(() => undefined);
    quebrado.mockRestore();
    expect(chamadasVisao).toEqual([]);
    expect((await dono.query('SELECT status FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0].status).toBe('ERRO');
  });

  it('cada leitura por IA registra o consumo (tokens) da empresa, sem texto nem nome de arquivo', async () => {
    const antes = await dono.query('SELECT count(*)::int AS n FROM vision_usages WHERE tenant_id = $1', [tenantA]);
    const r = await documento.executar(ctxA, baseId, { nomeOriginal: 'consumo.png', conteudo: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7]) });
    await segurarJobs();
    await processarDireto(tenantA, r.item.id);
    const linhas = (await dono.query('SELECT item_id, modelo, midia, tokens_entrada, tokens_saida FROM vision_usages WHERE tenant_id = $1 AND item_id = $2', [tenantA, r.item.id])).rows;
    expect(linhas).toEqual([{ item_id: r.item.id, modelo: 'gpt-4o-mini', midia: 'image/png', tokens_entrada: 1200, tokens_saida: 80 }]);
    expect((await dono.query('SELECT count(*)::int AS n FROM vision_usages WHERE tenant_id = $1', [tenantA])).rows[0].n).toBe(antes.rows[0].n + 1);
    const resumo = await usoVisao.executar(ctxA, {});
    expect(resumo.arquivos).toBeGreaterThanOrEqual(1);
    expect(resumo.tokensEntrada).toBeGreaterThanOrEqual(1200);
    // Outra empresa não vê o consumo.
    expect((await usoVisao.executar(ctxB, {})).arquivos).toBe(0);
    await expect(dono.query('UPDATE vision_usages SET tokens_entrada = 0 WHERE tenant_id = $1', [tenantA])).rejects.toThrow(/imutavel/);
  });

  describe('auditoria conhecimento.item_lido_por_ia (um evento por leitura paga, só números e códigos)', () => {
    const PNG = () => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, Math.floor(Math.random() * 255)]);
    const enviarEProcessar = async (nomeOriginal: string, conteudo: Buffer) => {
      const r = await documento.executar(ctxA, baseId, { nomeOriginal, conteudo });
      await segurarJobs();
      await processarDireto(tenantA, r.item.id);
      return r.item.id;
    };
    const status = async (itemId: string) => (await dono.query('SELECT status FROM knowledge_items WHERE id = $1', [itemId])).rows[0].status as string;

    it('imagem lida por IA: um evento com baseId, mídia, modelo e tokens, sem texto lido nem nome do arquivo; o envio mantém leituraPorIa', async () => {
      const itemId = await enviarEProcessar('cliente-joao-silva.png', PNG());
      expect(lidosPorIa(itemId)).toEqual([
        {
          tipo: 'conhecimento.item_lido_por_ia',
          entidade: 'knowledge_item',
          entidadeId: itemId,
          resumo: 'Imagem lida por IA',
          mudancas: { baseId, midia: 'image/png', modelo: 'gpt-4o-mini', tokensEntrada: 1200, tokensSaida: 80 },
        },
      ]);
      const texto = JSON.stringify(lidosPorIa(itemId));
      expect(texto).not.toContain('joao');
      expect(texto).not.toContain('pão de queijo');
      // Compatibilidade: o evento do envio continua com a marca para imagem.
      const envio = eventosAuditados.filter((e) => e.tipo === 'conhecimento.item_adicionado' && e.entidadeId === itemId);
      expect(envio).toHaveLength(1);
      expect(envio[0]!.mudancas).toMatchObject({ leituraPorIa: true });
    });

    it('PDF escaneado lido por IA registra o evento (mídia application/pdf)', async () => {
      const semTexto = vi.spyOn(extratorPdf, 'extrairTexto').mockResolvedValueOnce({ texto: '', paginas: 2 });
      const itemId = await enviarEProcessar('escaneado-auditoria.pdf', Buffer.from('%PDF-1.4\n...'));
      semTexto.mockRestore();
      expect(await status(itemId)).toBe('PRONTO');
      expect(lidosPorIa(itemId)).toHaveLength(1);
      expect(lidosPorIa(itemId)[0]).toMatchObject({ resumo: 'PDF escaneado lido por IA', mudancas: { midia: 'application/pdf', modelo: 'gpt-4o-mini' } });
    });

    it('PDF com texto suficiente usa o extrator local e não registra o evento', async () => {
      chamadasVisao.length = 0;
      const itemId = await enviarEProcessar('com-texto.pdf', Buffer.from('%PDF-1.4\n...'));
      expect(await status(itemId)).toBe('PRONTO');
      expect(chamadasVisao).toEqual([]);
      expect(lidosPorIa(itemId)).toEqual([]);
    });

    it('reprocessar depois de uma leitura por IA usa o texto guardado: não lê nem audita de novo', async () => {
      // A leitura dá certo e a gravação dos trechos falha de vez: item em ERRO, com o texto lido já guardado.
      const falhaTrechos = vi.spyOn(repo, 'gravarChunks').mockRejectedValueOnce(new ErroProcessamento('Falha simulada ao gravar trechos.'));
      chamadasVisao.length = 0;
      const r = await documento.executar(ctxA, baseId, { nomeOriginal: 'reprocessar.png', conteudo: PNG() });
      await segurarJobs();
      await expect(processarDireto(tenantA, r.item.id)).rejects.toBeInstanceOf(ErroJobPermanente);
      falhaTrechos.mockRestore();
      expect(await status(r.item.id)).toBe('ERRO');
      expect(lidosPorIa(r.item.id)).toHaveLength(1);

      await reprocessar.executar(ctxA, baseId, r.item.id);
      await segurarJobs();
      const jobs = await jobsDoItem(r.item.id);
      await processar.executar(jobCtx(tenantA), jobs.at(-1)!.payload as Record<string, unknown>, 1);
      expect(await status(r.item.id)).toBe('PRONTO');
      expect(chamadasVisao).toEqual(['image/png']);
      expect(lidosPorIa(r.item.id)).toHaveLength(1);
    });

    it('cada leitura paga tem um evento e um consumo, na empresa do item: se o texto lido não foi guardado, a nova tentativa lê e registra de novo', async () => {
      const usos = async (itemId: string) => (await dono.query('SELECT tenant_id, tokens_entrada, tokens_saida FROM vision_usages WHERE item_id = $1', [itemId])).rows;
      // Falha passageira ao guardar o texto lido: o item segue PROCESSANDO e a fila tenta de novo, sem texto guardado para reaproveitar.
      const falhaAoGuardar = vi.spyOn(repo, 'salvarConteudoExtraido').mockRejectedValueOnce(new Error('banco fora do ar'));
      chamadasVisao.length = 0;
      const r = await documento.executar(ctxA, baseId, { nomeOriginal: 'duas-leituras.png', conteudo: PNG() });
      await segurarJobs();
      await expect(processarDireto(tenantA, r.item.id, 1)).rejects.toThrow('banco fora do ar');
      falhaAoGuardar.mockRestore();
      expect(await status(r.item.id)).toBe('PROCESSANDO');
      expect(lidosPorIa(r.item.id)).toHaveLength(1);
      expect(await usos(r.item.id)).toHaveLength(1);

      await processarDireto(tenantA, r.item.id, 2);
      expect(await status(r.item.id)).toBe('PRONTO');
      expect(chamadasVisao).toEqual(['image/png', 'image/png']);
      // Duas leituras pagas: dois eventos e dois consumos (nunca mais consumos que leituras), todos da empresa A e com os tokens de cada leitura.
      expect(lidosPorIa(r.item.id)).toHaveLength(2);
      expect(empresasDasLeiturasPorIa.get(r.item.id)).toEqual([tenantA, tenantA]);
      expect(await usos(r.item.id)).toEqual([
        { tenant_id: tenantA, tokens_entrada: 1200, tokens_saida: 80 },
        { tenant_id: tenantA, tokens_entrada: 1200, tokens_saida: 80 },
      ]);
      for (const e of lidosPorIa(r.item.id)) expect(e.mudancas).toMatchObject({ baseId, tokensEntrada: 1200, tokensSaida: 80 });
    });

    it('falha ao gravar a auditoria não interrompe o processamento', async () => {
      const falhaAuditoria = vi.spyOn(auditoria, 'registrar').mockImplementation(async (_c, e) => {
        if (e.tipo === 'conhecimento.item_lido_por_ia') throw new Error('auditoria fora do ar');
        auditados.push(e.tipo);
        eventosAuditados.push(e);
      });
      try {
        const itemId = await enviarEProcessar('auditoria-falha.png', PNG());
        expect(await status(itemId)).toBe('PRONTO');
        expect(lidosPorIa(itemId)).toEqual([]);
      } finally {
        falhaAuditoria.mockRestore();
      }
    });
  });

  it('imagem com extensão errada ou conteúdo que não é imagem é recusada no envio', async () => {
    await expect(documento.executar(ctxA, baseId, { nomeOriginal: 'falsa.png', conteudo: Buffer.from('texto qualquer') })).rejects.toMatchObject({ status: 415 });
  });

  it('documento PDF usa o extrator; arquivo de tipo errado é recusado sem deixar rastro', async () => {
    const pdf = await documento.executar(ctxA, baseId, { nomeOriginal: 'manual.pdf', conteudo: Buffer.from('%PDF-1.4\n...') });
    await segurarJobs();
    await processarDireto(tenantA, pdf.item.id);
    expect((await dono.query('SELECT status, conteudo FROM knowledge_items WHERE id = $1', [pdf.item.id])).rows[0]).toMatchObject({ status: 'PRONTO', conteudo: 'Texto extraído do PDF de teste.' });

    const antes = { arquivos: arquivos.size, revisao: (await obterBase.executar(ctxA, baseId)).numeroRevisao };
    await expect(documento.executar(ctxA, baseId, { nomeOriginal: 'foto.png', conteudo: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0]) })).rejects.toMatchObject({ status: 415, codigo: 'ARQUIVO_NAO_SUPORTADO' });
    await expect(documento.executar(ctxA, baseId, { nomeOriginal: 'falso.pdf', conteudo: Buffer.from('isto é só texto') })).rejects.toMatchObject({ status: 415 });
    await expect(documento.executar(ctxA, baseId, { nomeOriginal: 'grande.txt', conteudo: Buffer.alloc(ambiente.UPLOAD_MAX_MB * 1024 * 1024 + 1, 97) })).rejects.toMatchObject({ status: 413 });
    expect({ arquivos: arquivos.size, revisao: (await obterBase.executar(ctxA, baseId)).numeroRevisao }).toEqual(antes);
  });

  it('documento sem texto vira ERRO "Não foi possível extrair texto" e o arquivo é apagado mesmo assim', async () => {
    const r = await documento.executar(ctxA, baseId, { nomeOriginal: 'vazio.txt', conteudo: Buffer.from('   \n  \n   ') });
    await segurarJobs();
    const [job] = await jobsDoItem(r.item.id);
    await expect(processarDireto(tenantA, r.item.id)).rejects.toBeInstanceOf(ErroJobPermanente);
    expect(arquivos.has(job.payload.arquivo)).toBe(false);
    expect((await dono.query('SELECT status, erro FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0]).toEqual({ status: 'ERRO', erro: MENSAGEM_SEM_TEXTO });
    // O arquivo original não existe mais: reprocessar pede novo envio.
    await expect(reprocessar.executar(ctxA, baseId, r.item.id)).rejects.toMatchObject({ codigo: 'REENVIO_NECESSARIO' });
  });

  it('modelo da OpenAI sem chave: item em ERRO com a mensagem da Upp', async () => {
    // Base com revisão registrada no modelo da OpenAI (configuração fora da demonstração).
    const base = await criarBase.executar(ctxA, { nome: `Sem chave ${sufixo}`, descricao: '', tipo: 'FAQ' });
    const emissor = new EventBus(new EventEmitter2());
    const fila = new FilaApiService(new EnfileirarJobUseCase(new FilaPrismaRepository(prisma)), new RegistroHandlers(), new FilaPrismaRepository(prisma));
    const faqProducao = new AdicionarFaqUseCase(
      repo,
      new TransacaoPrisma(prisma),
      new RevisaoService(repo, { ...ambiente, MODO_DEMONSTRACAO: false }, emissor),
      new EnfileirarProcessamento(fila, emissor),
      auditoria,
    );
    const r = await faqProducao.executar(ctxA, base.id, { pergunta: 'Tem frete grátis?', resposta: 'Acima de duzentos reais.' });
    await segurarJobs();
    expect((await dono.query('SELECT modelo_embedding FROM knowledge_revisions WHERE id = $1', [r.revisao.id])).rows[0].modelo_embedding).toBe('text-embedding-3-small');

    chaveOpenAi = { modelo: 'text-embedding-3-small', chave: null };
    await expect(processarDireto(tenantA, r.item.id)).rejects.toBeInstanceOf(ErroJobPermanente);
    expect((await dono.query('SELECT status, erro FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0]).toEqual({ status: 'ERRO', erro: MENSAGEM_SEM_CHAVE });
    chaveOpenAi = { modelo: 'demo-hash-v1', chave: null };
  });

  it('item PROCESSANDO sem job pendente é resgatado na partida; com job pendente, não', async () => {
    const r = await faq.executar(ctxA, baseId, { pergunta: 'Com job?', resposta: 'Sim.' });
    await segurarJobs();
    const semJob = await faq.executar(ctxA, baseId, { pergunta: 'Sem job?', resposta: 'Perdeu o job.' });
    await segurarJobs();
    await dono.query(`UPDATE jobs SET status = 'FALHOU' WHERE tenant_id = $1 AND payload->>'itemId' = $2`, [tenantA, semJob.item.id]);

    await registroJobs.onApplicationBootstrap();
    const estado = async (id: string) => (await dono.query('SELECT status, erro FROM knowledge_items WHERE id = $1', [id])).rows[0];
    expect((await estado(r.item.id)).status).toBe('PROCESSANDO');
    expect(await estado(semJob.item.id)).toMatchObject({ status: 'ERRO', erro: expect.stringContaining('interrompido') });
  });

  it('🟡-5: o histórico mostra o nome gravado na revisão (sem consultar usuários, que não existem mais)', async () => {
    const base = await criarBase.executar(ctxB, { nome: `Base da B ${sufixo}`, descricao: '', tipo: 'FAQ' });
    await faq.executar(ctxB, base.id, { pergunta: 'Pergunta da B?', resposta: 'Resposta.' });
    await segurarJobs();
    const historico = await revisoes.executar(ctxB, base.id);
    expect(historico[0]).toMatchObject({ autorNome: ctxB.usuarioNome, autorId: ctxB.usuarioId });
    expect((await dono.query('SELECT autor_nome FROM knowledge_revisions WHERE base_id = $1', [base.id])).rows[0].autor_nome).toBe(ctxB.usuarioNome);
  });

  it('🟡-6: job de processamento que a fila deu como FALHOU deixa o item em ERRO e apaga o upload; repetir não duplica', async () => {
    const r = await documento.executar(ctxA, baseId, { nomeOriginal: 'preso.txt', conteudo: Buffer.from('conteúdo que nunca será processado', 'utf8') });
    await segurarJobs();
    const [job] = await jobsDoItem(r.item.id);
    expect(arquivos.has(job.payload.arquivo)).toBe(true);
    await dono.query(`UPDATE jobs SET status = 'FALHOU' WHERE id = $1`, [job.id]);

    const emissorLocal = new EventEmitter2({ wildcard: true, delimiter: '.' });
    const emitidos: EventoDominio[] = [];
    emissorLocal.onAny((_n, e) => void emitidos.push(e as EventoDominio));
    const limpar = new LimparJobFalhadoUseCase(repo, armazenamento, new TransacaoPrisma(prisma), new EventBus(emissorLocal));
    await limpar.executar(tenantA, job.id);
    expect(arquivos.has(job.payload.arquivo)).toBe(false);
    expect((await dono.query('SELECT status FROM knowledge_items WHERE id = $1', [r.item.id])).rows[0].status).toBe('ERRO');
    await limpar.executar(tenantA, job.id); // idempotente
    expect(emitidos).toHaveLength(1);
    expect(emitidos[0]).toMatchObject({ nome: 'item.status', tenantId: tenantA, dados: { itemId: r.item.id, status: 'ERRO' } });
    // job de outro tenant ou de outro tipo é ignorado
    await limpar.executar(tenantB, job.id);
    await limpar.executar(tenantA, randomUUID());
  });
});
