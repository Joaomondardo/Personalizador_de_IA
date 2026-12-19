// DEV-364, EMP-2 (decisões do João, 18/12): tabelas de rascunho e de versões da empresa no molde de `agent_versions`
// (RLS, versão imutável, hash na publicação), `horario_atendimento` fora de `tenants` (`nome` fica, como nome interno), CNPJ sem índice único.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { DADOS_EMPRESA_VAZIOS, type DadosEmpresa } from '../domain/dados-empresa';
import { hashDadosEmpresa } from '../domain/services/rascunho-empresa';
import { DadosEmpresaPrismaRepository } from '../infrastructure/repositories/dados-empresa.prisma-repository';
import { EmpresaPrismaRepository } from '../infrastructure/repositories/empresa.prisma-repository';

const sufixo = randomUUID().slice(0, 8);
const idA = randomUUID();
const idB = randomUUID();
const idNova = randomUUID();
const global = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Master', tenantId: idA, papel: 'MASTER', requestId: 'teste' });
const clienteA = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestora A', tenantId: idA, papel: 'CLIENTE_GESTOR', requestId: 'teste' });
const clienteB = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestor B', tenantId: idB, papel: 'CLIENTE_GESTOR', requestId: 'teste' });
const CNPJ = '11222333000181';

let prisma: PrismaService;
let empresas: EmpresaPrismaRepository;
let repo: DadosEmpresaPrismaRepository;
let dono: pg.Client;
let painel: pg.Client;

const dados = (extra: Partial<DadosEmpresa> = {}): DadosEmpresa => ({
  ...DADOS_EMPRESA_VAZIOS,
  razaoSocial: 'Empresa de Teste Ltda',
  nomeFantasia: `Fantasia ${sufixo}`,
  cnpj: CNPJ,
  ...extra,
});
const autor = (ctx: ContextoAcesso) => ({ id: ctx.usuarioId, nome: ctx.usuarioNome });

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  empresas = new EmpresaPrismaRepository(prisma);
  repo = new DadosEmpresaPrismaRepository(prisma);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  painel = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await painel.connect();
  for (const [id, letra] of [[idA, 'a'], [idB, 'b']] as const) {
    await empresas.criar(global, { id, slug: `teste-dados-${letra}-${sufixo}`, nome: `Dados ${letra.toUpperCase()} ${sufixo}`, setor: '', produtos: '', diferenciais: '', publicoAlvo: '' });
  }
});

afterAll(async () => {
  const ids = [idA, idB, idNova];
  // As versões são imutáveis (gatilho): o dono desliga o gatilho só para limpar as linhas deste teste.
  // Numa transação: a trava da tabela segura qualquer outro teste até o gatilho voltar.
  await dono?.query('BEGIN');
  await dono?.query('ALTER TABLE empresa_versoes DISABLE TRIGGER empresa_versoes_imutavel');
  await dono?.query('DELETE FROM empresa_versoes WHERE tenant_id = ANY($1)', [ids]);
  await dono?.query('ALTER TABLE empresa_versoes ENABLE TRIGGER empresa_versoes_imutavel');
  await dono?.query('COMMIT');
  await dono?.query('DELETE FROM empresa_rascunhos WHERE tenant_id = ANY($1)', [ids]);
  await dono?.query('DELETE FROM tenants WHERE id = ANY($1)', [ids]);
  await painel?.end();
  await dono?.end();
  await prisma?.onModuleDestroy();
});

describe('dados da empresa: modelo (Postgres real)', () => {
  it('tenants não tem mais horario_atendimento, setor, diferenciais nem publico_alvo (EMP-4); nome (interno) e produtos ficam', async () => {
    const { rows } = await dono.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tenants'`,
    );
    const colunas = rows.map((r) => r.column_name);
    for (const saiu of ['horario_atendimento', 'setor', 'diferenciais', 'publico_alvo']) expect(colunas).not.toContain(saiu);
    expect(colunas).toEqual(expect.arrayContaining(['nome', 'produtos']));
  });

  it('as duas tabelas novas têm RLS ligada e CNPJ sem índice único', async () => {
    const { rows } = await dono.query<{ relname: string; relrowsecurity: boolean }>(
      `SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('empresa_rascunhos', 'empresa_versoes') ORDER BY relname`,
    );
    expect(rows).toEqual([
      { relname: 'empresa_rascunhos', relrowsecurity: true },
      { relname: 'empresa_versoes', relrowsecurity: true },
    ]);
    const indices = await dono.query<{ indexdef: string }>(`SELECT indexdef FROM pg_indexes WHERE tablename IN ('empresa_rascunhos', 'empresa_versoes')`);
    expect(indices.rows.filter((i) => /UNIQUE/i.test(i.indexdef) && /cnpj/i.test(i.indexdef))).toEqual([]);
  });

  it('criar empresa grava o nome interno (mostrado até a 1ª publicação) e produtos em tenants; setor, diferenciais e público-alvo vão só para o rascunho', async () => {
    const nova = await empresas.criar(global, {
      id: idNova, slug: `teste-dados-nova-${sufixo}`, nome: `Nova Fantasia ${sufixo}`, setor: 'Varejo', produtos: 'Pães', diferenciais: 'Fresco', publicoAlvo: 'Bairro',
    });
    expect(nova).toMatchObject({ nome: `Nova Fantasia ${sufixo}`, nomeInterno: `Nova Fantasia ${sufixo}` });
    const { rows } = await dono.query<{ nome: string }>('SELECT nome FROM tenants WHERE id = $1', [idNova]);
    expect(rows[0].nome).toBe(`Nova Fantasia ${sufixo}`);
    expect(nova).toMatchObject({ produtos: 'Pães' });
    for (const saiu of ['setor', 'diferenciais', 'publicoAlvo']) expect(nova).not.toHaveProperty(saiu);
    const r = await repo.obterRascunho(global, idNova);
    expect(r?.dados).toEqual({ ...DADOS_EMPRESA_VAZIOS, setor: 'Varejo', diferenciais: 'Fresco', publicoAlvo: 'Bairro' });
    expect(r?.revisao).toBe(0);
    expect(r?.hash).toBe(hashDadosEmpresa(r!.dados));
    expect((await empresas.listar(global, `nova fantasia ${sufixo}`)).map((e) => e.id)).toEqual([idNova]);
  });

  it('rascunho: grava com a revisão certa (sobe 1 e recalcula o hash); revisão velha não grava nada', async () => {
    const antes = await repo.obterRascunho(clienteA, idA);
    const novo = dados({ setor: 'Serviços' });
    const gravado = await repo.gravarRascunho(clienteA, idA, novo, antes!.revisao, autor(clienteA));
    expect(gravado).toMatchObject({ dados: novo, revisao: antes!.revisao + 1, hash: hashDadosEmpresa(novo), atualizadoPorNome: 'Gestora A' });
    expect(await repo.gravarRascunho(clienteA, idA, dados({ setor: 'Outro' }), antes!.revisao, autor(clienteA))).toBeNull();
    expect((await repo.obterRascunho(clienteA, idA))?.dados.setor).toBe('Serviços');
  });

  it('RLS: o cliente lê e grava só o próprio rascunho e as próprias versões', async () => {
    expect(await repo.obterRascunho(clienteA, idB)).toBeNull();
    const deB = await repo.obterRascunho(global, idB);
    expect(await repo.gravarRascunho(clienteA, idB, dados({ setor: 'Invasão' }), deB!.revisao, autor(clienteA))).toBeNull();
    expect((await repo.obterRascunho(global, idB))?.dados.setor).toBe('');
    await expect(
      repo.criarVersao(clienteA, { tenantId: idB, numero: 1, dados: dados(), hash: hashDadosEmpresa(dados()), nota: 'x', autorId: clienteA.usuarioId!, autorNome: 'Gestora A' }),
    ).rejects.toBeTruthy();
    expect(await repo.listarVersoes(clienteA, idB)).toEqual([]);
  });

  it('duas empresas com o mesmo CNPJ salvam e publicam', async () => {
    for (const ctx of [clienteA, clienteB]) {
      const tenantId = ctx.exigirTenant();
      const atual = await repo.obterRascunho(ctx, tenantId);
      const gravado = await repo.gravarRascunho(ctx, tenantId, dados({ nomeFantasia: `Mesmo CNPJ ${tenantId.slice(0, 4)}` }), atual!.revisao, autor(ctx));
      expect(gravado?.dados.cnpj).toBe(CNPJ);
      const numero = ((await repo.ultimaVersao(ctx, tenantId))?.numero ?? 0) + 1;
      const v = await repo.criarVersao(ctx, { tenantId, numero, dados: gravado!.dados, hash: gravado!.hash, nota: 'primeira', autorId: ctx.usuarioId!, autorNome: ctx.usuarioNome });
      expect(v).toMatchObject({ tenantId, numero, hash: gravado!.hash, nota: 'primeira' });
      expect((await repo.obterVersao(ctx, tenantId, numero))?.dados.cnpj).toBe(CNPJ);
    }
  });

  it('nome mostrado: o nome interno até a 1ª publicação (o rascunho não conta); depois, o nome fantasia publicado', async () => {
    // idNova ainda não publicou: mexer no nome fantasia do rascunho não muda o nome mostrado.
    const rNova = await repo.obterRascunho(global, idNova);
    await repo.gravarRascunho(global, idNova, { ...rNova!.dados, nomeFantasia: 'Fantasia só no rascunho' }, rNova!.revisao, autor(global));
    expect((await empresas.buscarPorId(global, idNova))?.nome).toBe(`Nova Fantasia ${sufixo}`);
    expect((await empresas.listar(global, 'fantasia só no rascunho')).map((e) => e.id)).not.toContain(idNova);

    // idA publicou no teste anterior: vale o nome fantasia publicado, na leitura e na busca; o nome interno continua guardado.
    const publicada = await repo.ultimaVersao(global, idA);
    const atual = await repo.obterRascunho(global, idA);
    await repo.gravarRascunho(global, idA, { ...atual!.dados, nomeFantasia: 'Só no rascunho' }, atual!.revisao, autor(global));
    const a = await empresas.buscarPorId(global, idA);
    expect(a?.nome).toBe(publicada!.dados.nomeFantasia);
    expect(a?.nomeInterno).toBe(`Dados A ${sufixo}`);
    expect((await empresas.listar(global, publicada!.dados.nomeFantasia)).map((e) => e.id)).toContain(idA);
    expect((await empresas.listar(global, 'só no rascunho')).map((e) => e.id)).not.toContain(idA);

    // A Upp muda o nome interno: quem já publicou continua mostrando o nome fantasia; quem não publicou mostra o novo nome interno.
    expect((await empresas.atualizar(global, idA, { nome: 'Interno novo A' })).nome).toBe(publicada!.dados.nomeFantasia);
    expect((await empresas.atualizar(global, idNova, { nome: `Interno novo ${sufixo}` })).nome).toBe(`Interno novo ${sufixo}`);
  });

  it('versão imutável: UPDATE e DELETE recusados, para o painel e para o dono', async () => {
    const v = await repo.ultimaVersao(global, idA);
    await expect(painel.query(`UPDATE empresa_versoes SET nota = 'mudou' WHERE id = $1`, [v!.id])).rejects.toBeTruthy();
    await expect(painel.query(`DELETE FROM empresa_versoes WHERE id = $1`, [v!.id])).rejects.toBeTruthy();
    await expect(dono.query(`UPDATE empresa_versoes SET nota = 'mudou' WHERE id = $1`, [v!.id])).rejects.toThrow();
    await expect(dono.query(`DELETE FROM empresa_versoes WHERE id = $1`, [v!.id])).rejects.toThrow();
    expect((await repo.obterVersao(global, idA, v!.numero))?.nota).toBe('primeira');
  });

  it('o número da versão não repete na mesma empresa', async () => {
    const v = await repo.ultimaVersao(global, idA);
    await expect(
      repo.criarVersao(global, { tenantId: idA, numero: v!.numero, dados: v!.dados, hash: v!.hash, nota: 'repetida', autorId: global.usuarioId!, autorNome: 'Master' }),
    ).rejects.toBeTruthy();
  });
  it('Frente H (migração 0004): o horário vai para o rascunho (jsonb) e para a versão; limpar volta a nulo; sem horário, a versão não ganha a chave', async () => {
    const dia = { aberto: true, periodos: [{ inicio: '08:00', fim: '12:00' }, { inicio: '13:30', fim: '18:00' }] };
    const horario = { dias: [dia, dia, dia, dia, dia, { aberto: true, periodos: [{ inicio: '09:00', fim: '13:00' }] }, { aberto: false, periodos: [] }] };
    const { rows: colunas } = await dono.query<{ column_name: string; data_type: string; is_nullable: string }>(
      `SELECT column_name, data_type, is_nullable FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'empresa_rascunhos' AND column_name IN ('horario', 'canais') ORDER BY column_name`,
    );
    expect(colunas).toEqual([
      { column_name: 'canais', data_type: 'jsonb', is_nullable: 'YES' },
      { column_name: 'horario', data_type: 'jsonb', is_nullable: 'YES' },
    ]);

    const atual = await repo.obterRascunho(clienteB, idB);
    expect(atual?.dados.horario).toBeNull();
    const novo = { ...atual!.dados, horario };
    const gravado = await repo.gravarRascunho(clienteB, idB, novo, atual!.revisao, autor(clienteB));
    expect(gravado?.dados.horario).toEqual(horario);
    expect(gravado?.hash).toBe(hashDadosEmpresa(novo));
    expect((await repo.obterRascunho(clienteB, idB))?.dados.horario).toEqual(horario);
    expect((await dono.query('SELECT horario FROM empresa_rascunhos WHERE tenant_id = $1', [idB])).rows[0].horario).toEqual(horario);

    const numero = ((await repo.ultimaVersao(clienteB, idB))?.numero ?? 0) + 1;
    await repo.criarVersao(clienteB, { tenantId: idB, numero, dados: gravado!.dados, hash: gravado!.hash, nota: 'com horário', autorId: clienteB.usuarioId!, autorNome: clienteB.usuarioNome });
    expect((await repo.obterVersao(clienteB, idB, numero))?.dados.horario).toEqual(horario);

    const limpo = await repo.gravarRascunho(clienteB, idB, { ...gravado!.dados, horario: null }, gravado!.revisao, autor(clienteB));
    expect(limpo?.dados.horario).toBeNull();
    expect((await dono.query('SELECT horario IS NULL AS nulo FROM empresa_rascunhos WHERE tenant_id = $1', [idB])).rows[0].nulo).toBe(true);
    await repo.criarVersao(clienteB, { tenantId: idB, numero: numero + 1, dados: limpo!.dados, hash: limpo!.hash, nota: 'sem horário', autorId: clienteB.usuarioId!, autorNome: clienteB.usuarioNome });
    const { rows } = await dono.query<{ dados: Record<string, unknown> }>('SELECT dados FROM empresa_versoes WHERE tenant_id = $1 AND numero = $2', [idB, numero + 1]);
    expect(Object.keys(rows[0].dados)).not.toContain('horario');
    expect((await repo.obterVersao(clienteB, idB, numero + 1))?.dados.horario).toBeNull();
  });
  it('Frente H (item 2): os canais vão para o rascunho (jsonb) e para a versão; sem canais, a versão não ganha a chave', async () => {
    const canais = { telefone: '1133334444', whatsapp: '', email: 'a@b.com.br', site: 'https://b.com.br', endereco: { rua: '', numero: '', complemento: '', bairro: '', cidade: 'Campinas', uf: 'SP', cep: '' }, instagram: '', facebook: '', tiktok: '', linkedin: '', outras: [{ nome: 'YouTube', link: 'https://youtube.com/@b' }] };
    const atual = await repo.obterRascunho(clienteB, idB);
    const gravado = await repo.gravarRascunho(clienteB, idB, { ...atual!.dados, canais }, atual!.revisao, autor(clienteB));
    expect(gravado?.dados.canais).toEqual(canais);
    expect((await dono.query('SELECT canais FROM empresa_rascunhos WHERE tenant_id = $1', [idB])).rows[0].canais).toEqual(canais);
    const numero = ((await repo.ultimaVersao(clienteB, idB))?.numero ?? 0) + 1;
    await repo.criarVersao(clienteB, { tenantId: idB, numero, dados: gravado!.dados, hash: gravado!.hash, nota: 'com canais', autorId: clienteB.usuarioId!, autorNome: clienteB.usuarioNome });
    expect((await repo.obterVersao(clienteB, idB, numero))?.dados.canais).toEqual(canais);
    const limpo = await repo.gravarRascunho(clienteB, idB, { ...gravado!.dados, canais: null }, gravado!.revisao, autor(clienteB));
    expect(limpo?.dados.canais).toBeNull();
    await repo.criarVersao(clienteB, { tenantId: idB, numero: numero + 1, dados: limpo!.dados, hash: limpo!.hash, nota: 'sem canais', autorId: clienteB.usuarioId!, autorNome: clienteB.usuarioNome });
    const { rows } = await dono.query<{ dados: Record<string, unknown> }>('SELECT dados FROM empresa_versoes WHERE tenant_id = $1 AND numero = $2', [idB, numero + 1]);
    expect(Object.keys(rows[0].dados)).not.toContain('canais');
  });
});
