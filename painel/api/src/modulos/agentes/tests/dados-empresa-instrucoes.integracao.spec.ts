// DEV-364, EMP-4 (Postgres real): o atendimento lê a versão PUBLICADA dos dados da empresa e o teste lê o RASCUNHO. Antes da 1ª publicação,
// o atendimento usa só o nome interno da conta (e os produtos, que ficam em `tenants` até a E3). Setor, diferenciais e público-alvo saíram de
// `tenants`: vivem só no rascunho e nas versões da empresa.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TransacaoPrisma } from '../../../compartilhado/infrastructure/transacao.prisma';
import { EmpresasApiService } from '../../empresas/application/api/empresas-api.service';
import { DadosEmpresaUseCase } from '../../empresas/application/use-cases/dados-empresa.use-case';
import { DadosEmpresaPrismaRepository } from '../../empresas/infrastructure/repositories/dados-empresa.prisma-repository';
import { EmpresaPrismaRepository } from '../../empresas/infrastructure/repositories/empresa.prisma-repository';
import { DadosEmpresaPromptUseCase } from '../application/use-cases/dados-empresa-prompt.use-case';
import { ABRE_TEXTO_CLIENTE, FECHA_TEXTO_CLIENTE, INSTRUCAO_DADOS_EMPRESA, INSTRUCAO_RAZAO_SOCIAL, SEM_PUBLICO_ALVO } from '../domain/services/prompt-compiler';

const sufixo = randomUUID().slice(0, 8);
const idA = randomUUID();
const NOME_INTERNO = `Conta Interna ${sufixo}`;
const CNPJ = '11222333000181';
const usuario = (nome: string, papel: 'MASTER' | 'CLIENTE_GESTOR') => ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: nome, tenantId: idA, papel, requestId: 'teste' });
const master = usuario('Master Fictício', 'MASTER');
const gestor = usuario('Gestora Fictícia', 'CLIENTE_GESTOR');

let prisma: PrismaService;
let dados: DadosEmpresaUseCase;
let prompt: DadosEmpresaPromptUseCase;
let dono: pg.Client;

async function salvar(patch: Record<string, string>) {
  const { rascunho } = await dados.obter(gestor, idA);
  await dados.salvar(gestor, idA, { revisaoBase: rascunho.revisao, patch });
}

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  const empresas = new EmpresaPrismaRepository(prisma);
  const repositorio = new DadosEmpresaPrismaRepository(prisma);
  const auditoria = { registrar: async () => undefined };
  dados = new DadosEmpresaUseCase(empresas, repositorio, new TransacaoPrisma(prisma), auditoria as never);
  prompt = new DadosEmpresaPromptUseCase(new EmpresasApiService(empresas, repositorio, {} as never));
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  // O setor informado na criação vai para o rascunho da empresa (não há mais coluna em `tenants`).
  await empresas.criar(master, { id: idA, slug: `teste-emp4-${sufixo}`, nome: NOME_INTERNO, setor: 'Setor da criação', produtos: 'Celulares', diferenciais: '', publicoAlvo: '' });
});

afterAll(async () => {
  await dono?.query('BEGIN');
  await dono?.query('ALTER TABLE empresa_versoes DISABLE TRIGGER empresa_versoes_imutavel');
  await dono?.query('DELETE FROM empresa_versoes WHERE tenant_id = $1', [idA]);
  await dono?.query('ALTER TABLE empresa_versoes ENABLE TRIGGER empresa_versoes_imutavel');
  await dono?.query('COMMIT');
  await dono?.query('DELETE FROM empresa_rascunhos WHERE tenant_id = $1', [idA]);
  await dono?.query('DELETE FROM tenants WHERE id = $1', [idA]);
  await dono?.end();
  await prisma?.onModuleDestroy();
});

describe('dados da empresa nas instruções: publicado no atendimento, rascunho no teste (Postgres real)', () => {
  it('tenants não tem mais setor, diferenciais nem público-alvo; produtos e o nome interno ficam', async () => {
    const r = await dono.query(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tenants'`);
    const colunas = r.rows.map((l: { column_name: string }) => l.column_name);
    for (const saiu of ['setor', 'diferenciais', 'publico_alvo']) expect(colunas).not.toContain(saiu);
    for (const fica of ['nome', 'produtos']) expect(colunas).toContain(fica);
    expect((await dados.obter(gestor, idA)).rascunho.dados.setor).toBe('Setor da criação');
  });

  it('antes da 1ª publicação: o atendimento usa só o nome interno e os produtos; o teste usa o rascunho', async () => {
    await salvar({ razaoSocial: 'Alfa Comércio Ltda', nomeFantasia: 'Loja Alfa', cnpj: CNPJ, diferenciais: 'Entrega rápida', publicoAlvo: 'Jovens' });

    const atendimento = await prompt.executar(gestor, 'publicado');
    expect(atendimento.dados).toBe(`Dados da empresa:\n${ABRE_TEXTO_CLIENTE}\nEmpresa: ${NOME_INTERNO}\nProdutos e serviços: Celulares\n${FECHA_TEXTO_CLIENTE}\n\n${INSTRUCAO_DADOS_EMPRESA}`);
    expect(atendimento.publicoAlvo).toBe(SEM_PUBLICO_ALVO);

    const teste = await prompt.executar(gestor, 'rascunho');
    expect(teste.dados).toBe(
      `Dados da empresa:\n${ABRE_TEXTO_CLIENTE}\nEmpresa: Loja Alfa\nRazão social: Alfa Comércio Ltda\nSetor: Setor da criação\nProdutos e serviços: Celulares\nDiferenciais: Entrega rápida\n${FECHA_TEXTO_CLIENTE}\n\n${INSTRUCAO_DADOS_EMPRESA}\n\n${INSTRUCAO_RAZAO_SOCIAL}`,
    );
    expect(teste.publicoAlvo).toContain('Jovens');
    expect(teste.dados).not.toContain(CNPJ);
  });

  it('depois de publicar: o atendimento lê a versão publicada; mudar o rascunho muda só o teste; publicar de novo muda o atendimento', async () => {
    await dados.publicar(gestor, idA, { nota: 'Primeira' });
    const publicado = await prompt.executar(gestor, 'publicado');
    expect(publicado.dados).toContain('\nEmpresa: Loja Alfa\nRazão social: Alfa Comércio Ltda\n');
    expect(publicado.dados).toContain(INSTRUCAO_RAZAO_SOCIAL);
    expect(publicado.dados).not.toContain(NOME_INTERNO);
    expect(publicado.dados).not.toContain(CNPJ);
    expect(publicado.publicoAlvo).toContain('Jovens');

    await salvar({ nomeFantasia: 'Loja Alfa Nova', setor: 'Atacado', publicoAlvo: 'Empresas' });
    expect(await prompt.executar(gestor, 'publicado')).toEqual(publicado);
    const teste = await prompt.executar(gestor, 'rascunho');
    expect(teste.dados).toContain('\nEmpresa: Loja Alfa Nova\n');
    expect(teste.dados).toContain('\nSetor: Atacado\n');
    expect(teste.publicoAlvo).toContain('Empresas');

    await dados.publicar(gestor, idA, { nota: 'Segunda' });
    const depois = await prompt.executar(gestor, 'publicado');
    expect(depois.dados).toContain('\nEmpresa: Loja Alfa Nova\n');
    expect(depois.publicoAlvo).toContain('Empresas');
    // Publicar a empresa não muda o nome interno da conta.
    expect((await dono.query('SELECT nome FROM tenants WHERE id = $1', [idA])).rows[0].nome).toBe(NOME_INTERNO);
  });

  it('rascunho com o nome fantasia em branco: o teste usa o nome interno; o atendimento segue com o publicado', async () => {
    await salvar({ nomeFantasia: '' });
    expect((await prompt.executar(gestor, 'rascunho')).dados).toContain(`\nEmpresa: ${NOME_INTERNO}\n`);
    expect((await prompt.executar(gestor, 'publicado')).dados).toContain('\nEmpresa: Loja Alfa Nova\n');
  });

  // SAU-4: `{{empresa}}` da saudação e do encerramento. O nome vai ao motor a cada execução, sem publicar o agente de novo.
  it('nome para a saudação: publicado no atendimento, rascunho no teste; muda sem publicar o agente', async () => {
    await salvar({ nomeFantasia: 'Loja Beta' });
    expect((await prompt.executar(gestor, 'rascunho')).nome).toBe('Loja Beta');
    expect((await prompt.executar(gestor, 'publicado')).nome).toBe('Loja Alfa Nova');
    await dados.publicar(gestor, idA, { nota: 'Terceira' });
    expect((await prompt.executar(gestor, 'publicado')).nome).toBe('Loja Beta');
  });

  it('o contato da conversa continua no fim do texto, nas duas fontes', async () => {
    const contato = { nome: 'Maria Souza', telefone: '+55 11 98888-7777' };
    for (const fonte of ['publicado', 'rascunho'] as const) {
      const { dados: texto } = await prompt.executar(gestor, fonte, contato);
      expect(texto.indexOf('### Contato atual')).toBeGreaterThan(texto.indexOf(INSTRUCAO_RAZAO_SOCIAL));
    }
  });
});
