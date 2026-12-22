// DEV-364, EMP-3 (decisões do João, 18/12): salvar rascunho, publicar, listar versões, restaurar (muda só o rascunho) e descartar
// (volta ao publicado). CLIENTE_GESTOR e Upp fazem tudo; o leitor só lê. Dois gestores ao mesmo tempo: quem salva por último é recusado.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../compartilhado/domain/erros';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TransacaoPrisma } from '../../../compartilhado/infrastructure/transacao.prisma';
import { DadosEmpresaUseCase } from '../application/use-cases/dados-empresa.use-case';
import { DADOS_EMPRESA_VAZIOS } from '../domain/dados-empresa';
import { hashDadosEmpresa } from '../domain/services/rascunho-empresa';
import { DadosEmpresaPrismaRepository } from '../infrastructure/repositories/dados-empresa.prisma-repository';
import { EmpresaPrismaRepository } from '../infrastructure/repositories/empresa.prisma-repository';

const sufixo = randomUUID().slice(0, 8);
const idA = randomUUID();
const idB = randomUUID();
const idSemRascunho = randomUUID();
const usuario = (nome: string, tenantId: string, papel: 'MASTER' | 'UPP' | 'CLIENTE_GESTOR' | 'CLIENTE_LEITOR') =>
  ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: nome, tenantId, papel, requestId: 'teste' });
const master = usuario('Master Fictício', idA, 'MASTER');
/** Como na sessão real: quem é da equipe entra pela conta da Upp, que não é nenhuma das empresas do teste. */
const upp = usuario('Upp Fictícia', randomUUID(), 'UPP');
const gestorA = usuario('Gestora A', idA, 'CLIENTE_GESTOR');
const outroGestorA = usuario('Gestor A2', idA, 'CLIENTE_GESTOR');
const leitorA = usuario('Leitor A', idA, 'CLIENTE_LEITOR');
const gestorB = usuario('Gestor B', idB, 'CLIENTE_GESTOR');
const CNPJ = '11222333000181';
const CNPJ_COM_MASCARA = '11.222.333/0001-81';

let prisma: PrismaService;
let empresas: EmpresaPrismaRepository;
let uc: DadosEmpresaUseCase;
let dono: pg.Client;
const eventos: Array<{ tipo: string; tenantId?: string; resumo?: string; mudancas?: unknown }> = [];

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  empresas = new EmpresaPrismaRepository(prisma);
  const auditoria = { registrar: async (_c: unknown, e: (typeof eventos)[number]) => void eventos.push(e) };
  uc = new DadosEmpresaUseCase(empresas, new DadosEmpresaPrismaRepository(prisma), new TransacaoPrisma(prisma), auditoria as never);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  await empresas.criar(master, { id: idA, slug: `teste-fluxo-a-${sufixo}`, nome: `Fluxo A ${sufixo}`, setor: 'Varejo', produtos: '', diferenciais: '', publicoAlvo: '' });
  await empresas.criar(master, { id: idB, slug: `teste-fluxo-b-${sufixo}`, nome: `Fluxo B ${sufixo}`, setor: '', produtos: '', diferenciais: '', publicoAlvo: '' });
  // Empresa que já existia sem rascunho (criada fora do repositório): o rascunho nasce na primeira leitura.
  await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [idSemRascunho, `teste-fluxo-c-${sufixo}`, `Fluxo C ${sufixo}`]);
});

afterAll(async () => {
  const ids = [idA, idB, idSemRascunho];
  // As versões são imutáveis (gatilho): o dono desliga o gatilho só para limpar as linhas deste teste, numa transação (a trava da tabela
  // segura qualquer outro teste até o gatilho voltar).
  await dono?.query('BEGIN');
  await dono?.query('ALTER TABLE empresa_versoes DISABLE TRIGGER empresa_versoes_imutavel');
  await dono?.query('DELETE FROM empresa_versoes WHERE tenant_id = ANY($1)', [ids]);
  await dono?.query('ALTER TABLE empresa_versoes ENABLE TRIGGER empresa_versoes_imutavel');
  await dono?.query('COMMIT');
  await dono?.query('DELETE FROM empresa_rascunhos WHERE tenant_id = ANY($1)', [ids]);
  await dono?.query('DELETE FROM tenants WHERE id = ANY($1)', [ids]);
  await dono?.end();
  await prisma?.onModuleDestroy();
});

beforeEach(() => {
  eventos.length = 0;
});

const completos = { razaoSocial: 'Fluxo A Comércio Ltda', nomeFantasia: `Fantasia A ${sufixo}`, cnpj: CNPJ_COM_MASCARA };

describe('dados da empresa: salvar, publicar, versões, restaurar e descartar (Postgres real)', () => {
  it('ler: gestor, leitor e Upp leem; antes da 1ª publicação não há versão publicada', async () => {
    for (const ctx of [gestorA, leitorA, upp, master]) {
      const v = await uc.obter(ctx, idA);
      expect(v.rascunho.dados).toEqual({ ...DADOS_EMPRESA_VAZIOS, setor: 'Varejo' });
      expect(v.rascunho.revisao).toBe(0);
      expect(v.publicada).toBeNull();
      expect(v.temAlteracoes).toBe(true);
    }
  });

  it('empresa sem rascunho: ele nasce vazio na primeira leitura (setor, diferenciais e público-alvo não existem mais em tenants, EMP-4)', async () => {
    const v = await uc.obter(upp, idSemRascunho);
    expect(v.rascunho).toMatchObject({ dados: { ...DADOS_EMPRESA_VAZIOS }, revisao: 0 });
    expect((await uc.obter(upp, idSemRascunho)).rascunho.revisao).toBe(0);
  });

  it('o cliente não alcança outra empresa (leitura nem escrita) e a tentativa é auditada', async () => {
    await expect(uc.obter(gestorA, idB)).rejects.toBeInstanceOf(ErroProibido);
    await expect(uc.salvar(gestorA, idB, { revisaoBase: 0, patch: { setor: 'Invasão' } })).rejects.toBeInstanceOf(ErroProibido);
    await expect(uc.publicar(gestorA, idB, { nota: 'x' })).rejects.toBeInstanceOf(ErroProibido);
    await expect(uc.listarVersoes(gestorA, idB)).rejects.toBeInstanceOf(ErroProibido);
    expect(eventos.map((e) => e.tipo)).toEqual(['acesso.negado', 'acesso.negado', 'acesso.negado', 'acesso.negado']);
    expect((await uc.obter(gestorB, idB)).rascunho.dados.setor).toBe('');
  });

  it('o leitor só lê: salvar, publicar, restaurar e descartar são recusados e nada muda', async () => {
    const antes = await uc.obter(leitorA, idA);
    const recusa = { status: 403, message: 'Seu perfil não pode editar os dados da empresa.' };
    await expect(uc.salvar(leitorA, idA, { revisaoBase: antes.rascunho.revisao, patch: { setor: 'Leitor' } })).rejects.toMatchObject(recusa);
    await expect(uc.publicar(leitorA, idA, { nota: 'x' })).rejects.toMatchObject(recusa);
    await expect(uc.restaurar(leitorA, idA, 1, {})).rejects.toMatchObject(recusa);
    await expect(uc.descartar(leitorA, idA, {})).rejects.toMatchObject(recusa);
    expect(await uc.obter(leitorA, idA)).toEqual(antes);
    expect(await uc.listarVersoes(leitorA, idA)).toEqual([]);
  });

  it('salvar: grava só os campos enviados, normaliza o CNPJ, sobe a revisão e audita só os nomes dos campos', async () => {
    const v = await uc.salvar(gestorA, idA, { revisaoBase: 0, patch: completos });
    expect(v.rascunho.dados).toEqual({ ...DADOS_EMPRESA_VAZIOS, ...completos, cnpj: CNPJ, setor: 'Varejo' });
    expect(v.rascunho).toMatchObject({ revisao: 1, atualizadoPorNome: 'Gestora A' });
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({ tipo: 'tenant.dados_alterados', tenantId: idA, mudancas: { campos: ['razaoSocial', 'nomeFantasia', 'cnpj'] } });
    const texto = JSON.stringify(eventos);
    for (const proibido of [CNPJ, CNPJ_COM_MASCARA, 'Comércio Ltda']) expect(texto).not.toContain(proibido);
    // Salvar não muda o cadastro em tenants, nem o nome mostrado (só publicar muda o nome mostrado).
    expect(await empresas.buscarPorId(master, idA)).toMatchObject({ nome: `Fluxo A ${sufixo}`, nomeInterno: `Fluxo A ${sufixo}` });
  });

  it('salvar: CNPJ inválido é recusado por campo; sem campo nenhum, também; nada é gravado', async () => {
    await expect(uc.salvar(gestorA, idA, { revisaoBase: 1, patch: { cnpj: '11.222.333/0001-82' } })).rejects.toMatchObject({ status: 400, detalhes: [{ campo: 'cnpj' }] });
    await expect(uc.salvar(gestorA, idA, { revisaoBase: 1, patch: {} })).rejects.toMatchObject({ status: 400 });
    expect((await uc.obter(gestorA, idA)).rascunho).toMatchObject({ revisao: 1, dados: { cnpj: CNPJ } });
    expect(eventos).toEqual([]);
  });

  it('dois gestores ao mesmo tempo: quem salva por último é recusado com o aviso e a revisão atual; o primeiro não se perde', async () => {
    const tela = await uc.obter(gestorA, idA);
    const primeiro = await uc.salvar(gestorA, idA, { revisaoBase: tela.rascunho.revisao, patch: { diferenciais: 'Do primeiro gestor' } });
    await expect(uc.salvar(outroGestorA, idA, { revisaoBase: tela.rascunho.revisao, patch: { diferenciais: 'Do segundo gestor' } })).rejects.toMatchObject({
      status: 409,
      codigo: 'RASCUNHO_DESATUALIZADO',
      message: 'Os dados da empresa foram alterados por outra pessoa. Atualize a tela para ver a versão mais recente.',
      detalhes: { revisaoAtual: primeiro.rascunho.revisao },
    });
    expect((await uc.obter(gestorA, idA)).rascunho.dados.diferenciais).toBe('Do primeiro gestor');

    // De verdade ao mesmo tempo: só um dos dois grava.
    const base = primeiro.rascunho.revisao;
    const corrida = await Promise.allSettled([
      uc.salvar(gestorA, idA, { revisaoBase: base, patch: { publicoAlvo: 'Corrida 1' } }),
      uc.salvar(outroGestorA, idA, { revisaoBase: base, patch: { publicoAlvo: 'Corrida 2' } }),
    ]);
    expect(corrida.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((corrida.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ codigo: 'RASCUNHO_DESATUALIZADO' });
    expect((await uc.obter(gestorA, idA)).rascunho.revisao).toBe(base + 1);
  });

  it('publicar exige nota, razão social, nome fantasia e CNPJ válido', async () => {
    await expect(uc.publicar(gestorA, idA, { nota: '   ' })).rejects.toMatchObject({ status: 400, detalhes: [{ campo: 'nota' }] });
    await expect(uc.publicar(gestorA, idA, { nota: 'x'.repeat(281) })).rejects.toMatchObject({ status: 400, detalhes: [{ campo: 'nota' }] });
    // A empresa B não preencheu nada: faltam os três campos.
    const erro = await uc.publicar(gestorB, idB, { nota: 'Primeira' }).catch((e) => e);
    expect(erro).toMatchObject({ status: 400 });
    expect((erro.detalhes as Array<{ campo: string }>).map((d) => d.campo).sort()).toEqual(['cnpj', 'nomeFantasia', 'razaoSocial']);
    // Só o CNPJ faltando também recusa.
    const b = await uc.salvar(gestorB, idB, { revisaoBase: 0, patch: { razaoSocial: 'Fluxo B Ltda', nomeFantasia: 'Fantasia B' } });
    await expect(uc.publicar(gestorB, idB, { nota: 'Primeira' })).rejects.toMatchObject({ status: 400, detalhes: [{ campo: 'cnpj' }] });
    expect(b.publicada).toBeNull();
    expect(await uc.listarVersoes(gestorB, idB)).toEqual([]);
  });

  it('publicar: cria a versão 1 com o hash dos dados, o autor e a nota; o nome mostrado passa a ser o nome fantasia publicado', async () => {
    const antes = await uc.obter(gestorA, idA);
    const v = await uc.publicar(gestorA, idA, { nota: '  Primeira publicação  ', revisaoBase: antes.rascunho.revisao });
    expect(v.publicada).toMatchObject({ numero: 1, dados: antes.rascunho.dados, nota: 'Primeira publicação', autorNome: 'Gestora A' });
    expect(v.temAlteracoes).toBe(false);
    expect(v.rascunho).toMatchObject({ revisao: antes.rascunho.revisao, dados: antes.rascunho.dados });
    const { rows } = await dono.query<{ hash: string; numero: number }>('SELECT hash, numero FROM empresa_versoes WHERE tenant_id = $1', [idA]);
    expect(rows).toEqual([{ numero: 1, hash: hashDadosEmpresa(antes.rascunho.dados) }]);
    expect(eventos.map((e) => e.tipo)).toEqual(['empresa.publicada']);
    expect(JSON.stringify(eventos)).not.toContain(CNPJ);
    expect((await empresas.buscarPorId(master, idA))?.nome).toBe(`Fantasia A ${sufixo}`);
  });

  it('publicar de novo sem mudar nada é recusado; com revisão velha, também', async () => {
    await expect(uc.publicar(gestorA, idA, { nota: 'De novo' })).rejects.toMatchObject({ status: 409, codigo: 'SEM_ALTERACOES' });
    const atual = await uc.obter(gestorA, idA);
    await uc.salvar(gestorA, idA, { revisaoBase: atual.rascunho.revisao, patch: { setor: 'Varejo e serviços' } });
    await expect(uc.publicar(outroGestorA, idA, { nota: 'Com tela velha', revisaoBase: atual.rascunho.revisao })).rejects.toMatchObject({ status: 409, codigo: 'RASCUNHO_DESATUALIZADO' });
    expect((await uc.listarVersoes(gestorA, idA)).map((x) => x.numero)).toEqual([1]);
  });

  it('a Upp publica a versão 2; a lista vem inteira, da mais nova para a mais antiga', async () => {
    const v = await uc.publicar(upp, idA, { nota: 'Setor ajustado' });
    expect(v.publicada).toMatchObject({ numero: 2, autorNome: 'Equipe Upp', dados: { setor: 'Varejo e serviços' } });
    const lista = await uc.listarVersoes(leitorA, idA);
    expect(lista.map((x) => ({ numero: x.numero, nota: x.nota, autorNome: x.autorNome, vigente: x.vigente }))).toEqual([
      { numero: 2, nota: 'Setor ajustado', autorNome: 'Equipe Upp', vigente: true },
      { numero: 1, nota: 'Primeira publicação', autorNome: 'Gestora A', vigente: false },
    ]);
    expect(lista[0].criadoEm).toBeInstanceOf(Date);
    // O que mudou desde a versão anterior (E6.1): só os nomes dos campos; a primeira não tem anterior.
    expect(lista.map((x) => x.mudou)).toEqual([['empresa.setor'], null]);
    expect(JSON.stringify(lista)).not.toContain('Varejo');
  });

  it('HIS-3: ver o conteúdo de uma versão: gestor, leitor e Upp leem; outra empresa não; versão que não existe é 404', async () => {
    for (const ctx of [gestorA, leitorA, upp, master]) {
      const v1 = await uc.obterVersao(ctx, idA, 1);
      expect(v1).toMatchObject({ numero: 1, nota: 'Primeira publicação', autorNome: 'Gestora A', vigente: false });
      expect(v1.dados).toEqual({ ...DADOS_EMPRESA_VAZIOS, ...completos, cnpj: CNPJ, setor: 'Varejo', diferenciais: 'Do primeiro gestor', publicoAlvo: v1.dados.publicoAlvo });
      expect(v1.criadoEm).toBeInstanceOf(Date);
    }
    expect(await uc.obterVersao(leitorA, idA, 2)).toMatchObject({ numero: 2, vigente: true, dados: { setor: 'Varejo e serviços' } });
    // Ler não muda nada nem gera evento.
    expect(eventos).toEqual([]);
    // O histórico é de cada empresa: a B não lê o da A, e a versão 1 da A não aparece como versão da B (que nunca publicou).
    await expect(uc.obterVersao(gestorB, idA, 1)).rejects.toBeInstanceOf(ErroProibido);
    await expect(uc.obterVersao(gestorB, idB, 1)).rejects.toMatchObject({ status: 404, codigo: 'VERSAO_NAO_ENCONTRADA' });
    await expect(uc.obterVersao(upp, idB, 1)).rejects.toMatchObject({ status: 404, codigo: 'VERSAO_NAO_ENCONTRADA' });
    await expect(uc.obterVersao(gestorA, idA, 99)).rejects.toMatchObject({ status: 404, codigo: 'VERSAO_NAO_ENCONTRADA' });
  });

  it('HIS-3: comparar versões da empresa no formato do agente (por etapa, antes e depois, quem e quando); outra empresa não; 404', async () => {
    const lista = await uc.listarVersoes(gestorA, idA);
    for (const ctx of [gestorA, leitorA, upp, master]) {
      const cmp = await uc.compararVersoes(ctx, idA, 1, 2);
      expect(cmp).toMatchObject({ a: 1, b: 2, versaoA: { numero: 1, autorNome: 'Gestora A' }, versaoB: { numero: 2, autorNome: 'Equipe Upp' } });
      expect(cmp.versaoB.criadoEm).toEqual(lista.find((v) => v.numero === 2)!.criadoEm);
      expect(cmp.etapas).toEqual([{ etapa: 'empresa', mudancas: [{ campo: 'empresa.setor', de: 'Varejo', para: 'Varejo e serviços' }] }]);
    }
    expect((await uc.compararVersoes(gestorA, idA, 2, 2)).etapas).toEqual([]);
    expect(eventos).toEqual([]);
    await expect(uc.compararVersoes(gestorB, idA, 1, 2)).rejects.toBeInstanceOf(ErroProibido);
    await expect(uc.compararVersoes(gestorA, idA, 1, 99)).rejects.toMatchObject({ status: 404, codigo: 'VERSAO_NAO_ENCONTRADA' });
  });

  it('restaurar muda só o rascunho: a versão publicada, a lista e o nome mostrado continuam iguais', async () => {
    const antes = await uc.obter(gestorA, idA);
    const v = await uc.restaurar(gestorA, idA, 1, { revisaoBase: antes.rascunho.revisao });
    expect(v.rascunho.dados.setor).toBe('Varejo');
    expect(v.rascunho.revisao).toBe(antes.rascunho.revisao + 1);
    expect(v.publicada).toMatchObject({ numero: 2, dados: { setor: 'Varejo e serviços' } });
    expect(v.temAlteracoes).toBe(true);
    expect((await uc.listarVersoes(gestorA, idA)).map((x) => x.numero)).toEqual([2, 1]);
    expect(eventos).toMatchObject([{ tipo: 'empresa.versao_restaurada', tenantId: idA, mudancas: { numero: 1 } }]);
    await expect(uc.restaurar(gestorA, idA, 99, {})).rejects.toMatchObject({ status: 404, codigo: 'VERSAO_NAO_ENCONTRADA' });
  });

  it('restaurar por cima de alterações não publicadas pede confirmação; a Upp também restaura', async () => {
    // O rascunho está diferente do publicado (restauração anterior): sem confirmar, recusa e nada muda.
    await expect(uc.restaurar(upp, idA, 2, {})).rejects.toMatchObject({ status: 409, codigo: 'CONFIRMACAO_NECESSARIA' });
    expect((await uc.obter(upp, idA)).rascunho.dados.setor).toBe('Varejo');
    const v = await uc.restaurar(upp, idA, 2, { confirmar: true });
    expect(v.rascunho).toMatchObject({ dados: { setor: 'Varejo e serviços' }, atualizadoPorNome: 'Equipe Upp' });
    expect(v.temAlteracoes).toBe(false);
  });

  it('descartar volta o rascunho ao publicado; sem nada publicado, é recusado', async () => {
    const atual = await uc.obter(gestorA, idA);
    await uc.salvar(gestorA, idA, { revisaoBase: atual.rascunho.revisao, patch: { nomeFantasia: 'Rascunho que vai embora', cnpj: '' } });
    eventos.length = 0;
    const v = await uc.descartar(gestorA, idA, {});
    expect(v.rascunho.dados).toEqual(v.publicada!.dados);
    expect(v.rascunho.revisao).toBe(atual.rascunho.revisao + 2);
    expect(v.temAlteracoes).toBe(false);
    expect(eventos.map((e) => e.tipo)).toEqual(['empresa.rascunho_descartado']);
    // Com tela velha, é recusado como no salvar.
    await expect(uc.descartar(outroGestorA, idA, { revisaoBase: atual.rascunho.revisao })).rejects.toMatchObject({ status: 409, codigo: 'RASCUNHO_DESATUALIZADO' });
    // A empresa B nunca publicou.
    await expect(uc.descartar(gestorB, idB, {})).rejects.toMatchObject({ status: 409, codigo: 'SEM_VERSAO_PUBLICADA' });
    expect((await uc.obter(gestorB, idB)).rascunho.dados.nomeFantasia).toBe('Fantasia B');
  });

  it('empresa que não existe: 404', async () => {
    await expect(uc.obter(upp, randomUUID())).rejects.toMatchObject({ status: 404 });
  });
});

// Frente H, item 1: horário de funcionamento no rascunho da empresa (blocos por dia; nada de texto livre).
describe('dados da empresa: horário de funcionamento (Frente H)', () => {
  const dia = { aberto: true, periodos: [{ inicio: '08:00', fim: '12:00' }, { inicio: '13:30', fim: '18:00' }] };
  const fechado = { aberto: false, periodos: [] };
  const horario = { dias: [dia, dia, dia, dia, dia, fechado, fechado] };

  it('salvar o horário: grava, sobe a revisão, audita só o nome do campo; fim antes do início é recusado por campo e nada muda', async () => {
    const antes = await uc.obter(gestorB, idB);
    const v = await uc.salvar(gestorB, idB, { revisaoBase: antes.rascunho.revisao, patch: { horario } });
    expect(v.rascunho.dados.horario).toEqual(horario);
    expect(v.rascunho.revisao).toBe(antes.rascunho.revisao + 1);
    expect(v.rascunho.dados.nomeFantasia).toBe(antes.rascunho.dados.nomeFantasia);
    expect(eventos.at(-1)).toMatchObject({ tipo: 'tenant.dados_alterados', mudancas: { campos: ['horario'] } });
    expect(JSON.stringify(eventos)).not.toContain('13:30');

    const ruim = { dias: [{ aberto: true, periodos: [{ inicio: '18:00', fim: '08:00' }] }, ...horario.dias.slice(1)] };
    await expect(uc.salvar(gestorB, idB, { revisaoBase: v.rascunho.revisao, patch: { horario: ruim } })).rejects.toMatchObject({
      status: 400,
      detalhes: [{ campo: 'horario.dias.0.periodos.0.fim', mensagem: 'O fim vem antes do início.' }],
    });
    expect((await uc.obter(gestorB, idB)).rascunho).toMatchObject({ revisao: v.rascunho.revisao, dados: { horario } });
  });

  it('salvar o mesmo horário de novo não sobe a revisão nem audita; null limpa', async () => {
    const atual = await uc.obter(gestorB, idB);
    eventos.length = 0;
    const igual = await uc.salvar(gestorB, idB, { revisaoBase: atual.rascunho.revisao, patch: { horario: JSON.parse(JSON.stringify(horario)) } });
    expect(igual.rascunho.revisao).toBe(atual.rascunho.revisao);
    expect(eventos).toEqual([]);
    const limpo = await uc.salvar(gestorB, idB, { revisaoBase: atual.rascunho.revisao, patch: { horario: null } });
    expect(limpo.rascunho.dados.horario).toBeNull();
  });
});

// Frente H, item 2: canais de contato no rascunho (todos opcionais, cada um no seu campo).
describe('dados da empresa: canais de contato (Frente H)', () => {
  it('salvar: normaliza, grava, audita só o nome do campo; erro no próprio campo; vazio limpa', async () => {
    const antes = await uc.obter(gestorB, idB);
    const v = await uc.salvar(gestorB, idB, { revisaoBase: antes.rascunho.revisao, patch: { canais: { whatsapp: '(11) 98888-7777', email: 'Vendas@Empresa.com.br', endereco: { cidade: 'Campinas', uf: 'sp' } } } });
    expect(v.rascunho.dados.canais).toMatchObject({ whatsapp: '11988887777', email: 'vendas@empresa.com.br', endereco: { cidade: 'Campinas', uf: 'SP' } });
    expect(eventos.at(-1)).toMatchObject({ tipo: 'tenant.dados_alterados', mudancas: { campos: ['canais'] } });
    expect(JSON.stringify(eventos)).not.toContain('98888');

    await expect(uc.salvar(gestorB, idB, { revisaoBase: v.rascunho.revisao, patch: { canais: { site: 'javascript:alert(1)' } } })).rejects.toMatchObject({
      status: 400,
      detalhes: [{ campo: 'canais.site' }],
    });
    const limpo = await uc.salvar(gestorB, idB, { revisaoBase: v.rascunho.revisao, patch: { canais: { whatsapp: '' } } });
    expect(limpo.rascunho.dados.canais).toBeNull();
  });
});
