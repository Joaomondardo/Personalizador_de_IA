import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Transacao, TransacaoCtx } from '../../../compartilhado/domain/transacao';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { CifraCredenciais, decifrar } from '../../../compartilhado/infrastructure/cifra';
import type { AuditoriaApi, EventoAuditoria } from '../../auditoria/application/api/auditoria.api';
import { RegistroConsultaUsoProvedor } from '../application/ports/consulta-uso-provedor.port';
import type { AlteracaoProvedor, NovoProvedor, ProvedoresRepositorio } from '../application/ports/provedores-repositorio.port';
import { AtualizarProvedorUseCase } from '../application/use-cases/atualizar-provedor.use-case';
import { ConsultarProvedoresUseCase } from '../application/use-cases/consultar-provedores.use-case';
import { CriarProvedorUseCase } from '../application/use-cases/criar-provedor.use-case';
import { RemoverProvedorUseCase } from '../application/use-cases/remover-provedor.use-case';
import type { ProvedorArmazenado } from '../domain/provedor';
import { montarModelos } from '../domain/services/visoes-provedor';

const CHAVE = randomBytes(32).toString('base64');
const SEGREDO = 'sk-proj-segredo-de-teste-9876';
const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp', tenantId: randomUUID(), papel: 'MASTER', requestId: 'teste' });

function ambiente(demo: boolean): Ambiente {
  return { CHAVE_CREDENCIAIS: CHAVE, MODO_DEMONSTRACAO: demo } as Ambiente;
}

class RepoMemoria implements ProvedoresRepositorio {
  linhas = new Map<string, ProvedorArmazenado>();

  listar() { return Promise.resolve([...this.linhas.values()]); }
  listarAtivos() { return Promise.resolve([...this.linhas.values()].filter((p) => p.ativo)); }
  obter(_c: ContextoAcesso, id: string) { return Promise.resolve(this.linhas.get(id) ?? null); }
  criar(_c: ContextoAcesso, d: NovoProvedor) {
    const p: ProvedorArmazenado = { id: randomUUID(), tenantId: null, ativo: true, criadoEm: new Date(), atualizadoEm: new Date(), ...d };
    this.linhas.set(p.id, p);
    return Promise.resolve(p);
  }
  atualizar(_c: ContextoAcesso, id: string, d: AlteracaoProvedor) {
    const atual = this.linhas.get(id);
    if (!atual) return Promise.resolve(null);
    const novo = { ...atual, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)) } as ProvedorArmazenado;
    this.linhas.set(id, novo);
    return Promise.resolve(novo);
  }
}

function montar(demo = false) {
  const repo = new RepoMemoria();
  const eventos: EventoAuditoria[] = [];
  const auditoria: AuditoriaApi = { registrar: (_c, e) => { eventos.push(e); return Promise.resolve(); }, listar: () => Promise.reject(new Error('x')) };
  const transacao = { executar: (_c: ContextoAcesso, fn: (t: TransacaoCtx) => Promise<unknown>) => fn({} as TransacaoCtx) } as unknown as Transacao;
  const cifra = new CifraCredenciais(ambiente(demo));
  const registro = new RegistroConsultaUsoProvedor();
  return {
    repo, eventos, registro, cifra,
    criar: new CriarProvedorUseCase(repo, auditoria, transacao, cifra),
    atualizar: new AtualizarProvedorUseCase(repo, auditoria, transacao, cifra, registro),
    remover: new RemoverProvedorUseCase(repo, auditoria, transacao, registro),
    consultas: new ConsultarProvedoresUseCase(repo, ambiente(demo), cifra),
  };
}

const entrada = { nome: 'OpenAI teste', tipo: 'openai' as const, credencial: SEGREDO, modelos: [{ id: 'gpt-5-mini', nome: 'GPT-5 mini', esforcos: ['low', 'high'] }], urlPrecos: 'https://openai.com/api/pricing/' };

describe('montarModelos', () => {
  it('deriva raciocinio dos esforços, mantém formatacao falsa e tira esforço repetido', () => {
    expect(montarModelos([{ id: 'a', nome: 'A', esforcos: ['low', 'low', 'high'] }, { id: 'b', nome: 'B', esforcos: [] }])).toEqual([
      { id: 'a', nome: 'A', raciocinio: true, esforcos: ['low', 'high'], formatacao: false, oferecer: false, bomPara: '', custo: null },
      { id: 'b', nome: 'B', raciocinio: false, esforcos: [], formatacao: false, oferecer: false, bomPara: '', custo: null },
    ]);
  });
});

describe('montarModelos: escolha simples do modelo', () => {
  it('guarda se o modelo é oferecido ao cliente, a linha "bom para" (sem espaços nas pontas) e a faixa de custo', () => {
    expect(montarModelos([{ id: 'a', nome: 'A', esforcos: ['low'], oferecer: true, bomPara: '  Respostas rápidas  ', custo: 'baixo' }])).toEqual([
      { id: 'a', nome: 'A', raciocinio: true, esforcos: ['low'], formatacao: false, oferecer: true, bomPara: 'Respostas rápidas', custo: 'baixo' },
    ]);
  });
});

describe('criar provedor', () => {
  it('grava a credencial cifrada no formato v1, guarda só os 4 finais e nunca a devolve', async () => {
    const m = montar();
    const r = await m.criar.executar(ctx, entrada);
    const gravado = [...m.repo.linhas.values()][0]!;
    expect(gravado.credencialCifrada).toMatch(/^v1:[^:]+:[^:]+:[^:]+$/);
    expect(gravado.credencialCifrada).not.toContain(SEGREDO);
    expect(decifrar(gravado.credencialCifrada!, CHAVE)).toBe(SEGREDO);
    expect(gravado.credencialFinal).toBe('9876');
    expect(r).toMatchObject({ temChave: true, credencialFinal: '9876', ativo: true });
    expect(JSON.stringify(r)).not.toContain(SEGREDO);
    expect(JSON.stringify(r)).not.toContain('v1:');
  });

  it('audita sem valor sensível', async () => {
    const m = montar();
    await m.criar.executar(ctx, entrada);
    const e = m.eventos[0]!;
    expect(e.tipo).toBe('provedor.criado');
    expect(JSON.stringify(e)).not.toContain(SEGREDO);
    expect(JSON.stringify(e)).not.toContain('v1:');
  });
});

describe('atualizar provedor', () => {
  it('troca a credencial, o nome e a lista de modelos', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, entrada);
    const r = await m.atualizar.executar(ctx, id, { nome: 'Outro', credencial: 'sk-nova-chave-0001', modelos: [{ id: 'gpt-5', nome: 'GPT-5', esforcos: ['medium'] }] });
    expect(r).toMatchObject({ nome: 'Outro', credencialFinal: '0001' });
    expect(r.modelos).toEqual([{ id: 'gpt-5', nome: 'GPT-5', raciocinio: true, esforcos: ['medium'], formatacao: false, oferecer: false, bomPara: '', custo: null }]);
    expect(decifrar(m.repo.linhas.get(id)!.credencialCifrada!, CHAVE)).toBe('sk-nova-chave-0001');
    const e = m.eventos.at(-1)!;
    expect(e.tipo).toBe('provedor.atualizado');
    expect((e.mudancas as { credencialAlterada: boolean }).credencialAlterada).toBe(true);
    expect(JSON.stringify(e)).not.toContain('sk-nova');
  });

  it('desativar e reativar não mexe na credencial', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, entrada);
    const cifrada = m.repo.linhas.get(id)!.credencialCifrada;
    expect((await m.atualizar.executar(ctx, id, { ativo: false })).ativo).toBe(false);
    expect((await m.atualizar.executar(ctx, id, { ativo: true })).ativo).toBe(true);
    expect(m.repo.linhas.get(id)!.credencialCifrada).toBe(cifrada);
  });

  it('sem mudança real não grava nem audita', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, entrada);
    const antes = m.eventos.length;
    await m.atualizar.executar(ctx, id, { nome: entrada.nome });
    expect(m.eventos).toHaveLength(antes);
  });

  it('provedor inexistente é 404 e o de demonstração não aceita chave', async () => {
    const m = montar();
    await expect(m.atualizar.executar(ctx, randomUUID(), { nome: 'x' })).rejects.toMatchObject({ codigo: 'PROVEDOR_NAO_ENCONTRADO', status: 404 });
    const demo = await m.repo.criar(ctx, { nome: 'Demo', tipo: 'demonstracao', credencialCifrada: null, credencialFinal: null, modelos: [], faixas: null, urlPrecos: '' });
    await expect(m.atualizar.executar(ctx, demo.id, { credencial: 'sk-qualquer-coisa' })).rejects.toMatchObject({ codigo: 'PROVEDOR_DEMONSTRACAO' });
  });
});

describe('remover provedor', () => {
  it('fica bloqueado enquanto o módulo agentes não informa o uso', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, entrada);
    await expect(m.remover.executar(ctx, id)).rejects.toMatchObject({
      codigo: 'REMOCAO_INDISPONIVEL',
      status: 409,
      message: 'Remoção indisponível até o módulo de agentes informar o uso do provedor.',
    });
    expect(m.repo.linhas.get(id)!.ativo).toBe(true);
  });

  it('provedor em uso não é removido', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, entrada);
    m.registro.registrar({ implementada: true, emUso: () => Promise.resolve(true) });
    await expect(m.remover.executar(ctx, id)).rejects.toMatchObject({ codigo: 'PROVEDOR_EM_USO', status: 409 });
    expect(m.repo.linhas.get(id)!.ativo).toBe(true);
  });

  it('sem uso: desativa, apaga a credencial e audita (sem hard delete)', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, entrada);
    m.registro.registrar({ implementada: true, emUso: () => Promise.resolve(false) });
    const r = await m.remover.executar(ctx, id);
    expect(r).toMatchObject({ ativo: false, temChave: false, credencialFinal: null });
    expect(m.repo.linhas.has(id)).toBe(true);
    expect(m.eventos.at(-1)?.tipo).toBe('provedor.removido');
  });

  it('provedor inexistente é 404', async () => {
    await expect(montar().remover.executar(ctx, randomUUID())).rejects.toMatchObject({ status: 404 });
  });
});

describe('leituras para outros módulos e para o editor do cliente', () => {
  it('obterAtivo: devolve sem credencial; inativo ou inexistente é null', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, entrada);
    const p = await m.consultas.obterAtivo(ctx, id);
    expect(p).toMatchObject({ id, temChave: true, possuiCredencial: true, credencialFinal: '9876' });
    expect(JSON.stringify(p)).not.toContain('v1:');
    await m.atualizar.executar(ctx, id, { ativo: false });
    expect(await m.consultas.obterAtivo(ctx, id)).toBeNull();
    expect(await m.consultas.obterAtivo(ctx, randomUUID())).toBeNull();
  });

  it('listarDisponiveis: só ativos; demonstração só com MODO_DEMONSTRACAO', async () => {
    for (const [demo, esperado] of [[false, ['OpenAI teste']], [true, ['OpenAI teste', 'Demo']]] as const) {
      const m = montar(demo);
      await m.criar.executar(ctx, entrada);
      await m.repo.criar(ctx, { nome: 'Demo', tipo: 'demonstracao', credencialCifrada: null, credencialFinal: null, modelos: [], faixas: null, urlPrecos: '' });
      const inativo = await m.criar.executar(ctx, { ...entrada, nome: 'Inativo' });
      await m.atualizar.executar(ctx, inativo.id, { ativo: false });
      const lista = await m.consultas.listarDisponiveis(ctx);
      expect(lista.map((p) => p.nome)).toEqual(esperado);
      expect(Object.keys(lista[0]!).sort()).toEqual(['faixas', 'id', 'modelos', 'nome', 'origem', 'temChave', 'tipo', 'urlPrecos']);
    }
  });

  it('listarDisponiveis: urlPrecos só https, senão null', async () => {
    const m = montar(false);
    await m.criar.executar(ctx, entrada);
    for (const [url, esperado] of [['http://exemplo.com/precos', null], ['javascript:alert(1)', null], ['', null], ['https://openai.com/api/pricing/', 'https://openai.com/api/pricing/']] as const) {
      const [p] = await m.consultas.listarDisponiveis(ctx);
      await m.repo.atualizar(ctx, p!.id, { urlPrecos: url });
      expect((await m.consultas.listarDisponiveis(ctx))[0]!.urlPrecos).toBe(esperado);
    }
  });

  it('chaveParaEmbedding: OpenAI com chave, demonstração sem chave ou erro claro', async () => {
    const m = montar(false);
    await expect(m.consultas.chaveParaEmbedding(ctx)).rejects.toMatchObject({ codigo: 'PROVEDOR_SEM_CHAVE' });
    const { id } = await m.criar.executar(ctx, entrada);
    expect(await m.consultas.chaveParaEmbedding(ctx)).toMatchObject({ modelo: 'text-embedding-3-small', chave: SEGREDO });
    await m.atualizar.executar(ctx, id, { ativo: false });
    await expect(m.consultas.chaveParaEmbedding(ctx)).rejects.toMatchObject({ codigo: 'PROVEDOR_SEM_CHAVE' });

    const d = montar(true);
    expect(await d.consultas.chaveParaEmbedding(ctx)).toMatchObject({ modelo: 'demo-hash-v1', chave: null });
    await d.criar.executar(ctx, entrada);
    expect((await d.consultas.chaveParaEmbedding(ctx)).modelo).toBe('text-embedding-3-small');
  });

  it('chave ilegível vira erro claro, sem vazar o conteúdo', async () => {
    const m = montar();
    await m.repo.criar(ctx, { nome: 'Quebrado', tipo: 'openai', credencialCifrada: 'v1:a:b:c', credencialFinal: 'xxxx', modelos: [], faixas: null, urlPrecos: '' });
    await expect(m.consultas.chaveParaEmbedding(ctx)).rejects.toMatchObject({ codigo: 'PROVEDOR_CHAVE_ILEGIVEL' });
  });
});

describe('chaveParaVisao (leitura de imagem: a chave da empresa, se houver; senão, a da Upp)', () => {
  const empresa = ctx.exigirTenant();
  const outraEmpresa = randomUUID();
  const DEMONSTRACAO = { modelo: 'demo-hash-v1', chave: null, provedorId: null, chaveDaEmpresa: false };

  function semear(m: ReturnType<typeof montar>, tenantId: string | null, extra: Partial<ProvedorArmazenado> = {}) {
    const p: ProvedorArmazenado = {
      id: randomUUID(), nome: 'p', tipo: 'openai', ativo: true, modelos: [], faixas: null, urlPrecos: '', tenantId,
      credencialCifrada: m.cifra.cifrar(SEGREDO), credencialFinal: '9876', criadoEm: new Date(), atualizadoEm: new Date(), ...extra,
    };
    m.repo.linhas.set(p.id, p);
    return p;
  }

  it('openai ativo da própria empresa com credencial devolve a chave decifrada', async () => {
    const m = montar(false);
    const p = semear(m, empresa);
    expect(await m.consultas.chaveParaVisao(ctx)).toEqual({ modelo: 'text-embedding-3-small', chave: SEGREDO, provedorId: p.id, chaveDaEmpresa: true });
  });

  // Decisão do João, 21/12/2026: na v2 a empresa não tem onde cadastrar chave, então a leitura passa a usar a da Upp.
  it('sem chave da empresa, usa a da Upp (tenantId null)', async () => {
    const m = montar(false);
    const p = semear(m, null);
    expect(await m.consultas.chaveParaVisao(ctx)).toEqual({ modelo: 'text-embedding-3-small', chave: SEGREDO, provedorId: p.id, chaveDaEmpresa: false });
  });

  it('sem chave nenhuma: PROVEDOR_SEM_CHAVE', async () => {
    const m = montar(false);
    await expect(m.consultas.chaveParaVisao(ctx)).rejects.toMatchObject({ codigo: 'PROVEDOR_SEM_CHAVE' });
  });

  it('modo demonstração nunca devolve chave, nem com a da Upp ou a da empresa cadastradas (nenhuma chamada paga)', async () => {
    const m = montar(true);
    expect(await m.consultas.chaveParaVisao(ctx)).toEqual(DEMONSTRACAO);
    semear(m, null);
    expect(await m.consultas.chaveParaVisao(ctx)).toEqual(DEMONSTRACAO);
    semear(m, empresa);
    expect(await m.consultas.chaveParaVisao(ctx)).toEqual(DEMONSTRACAO);
  });

  it('provedor de OUTRA empresa não serve', async () => {
    const m = montar(false);
    semear(m, outraEmpresa);
    await expect(m.consultas.chaveParaVisao(ctx)).rejects.toMatchObject({ codigo: 'PROVEDOR_SEM_CHAVE' });
  });

  it('a chave de OUTRA empresa nunca passa na frente da chave da Upp, em nenhuma das leituras', async () => {
    const m = montar(false);
    semear(m, outraEmpresa, { credencialCifrada: m.cifra.cifrar('sk-de-outra-empresa'), modelos: montarModelos([{ id: 'm', nome: 'M', esforcos: [] }]) });
    const daUpp = semear(m, null, { modelos: montarModelos([{ id: 'm', nome: 'M', esforcos: [] }]) });
    expect(await m.consultas.chaveParaVisao(ctx)).toMatchObject({ chave: SEGREDO, provedorId: daUpp.id, chaveDaEmpresa: false });
    expect(await m.consultas.chaveParaEmbedding(ctx)).toMatchObject({ chave: SEGREDO, provedorId: daUpp.id, chaveDaEmpresa: false });
    expect(await m.consultas.provedorParaRespostaDeBase(ctx)).toMatchObject({ provedorId: daUpp.id });
  });

  it('provedor da empresa inativo, sem credencial ou de outro tipo não serve', async () => {
    const m = montar(false);
    semear(m, empresa, { ativo: false });
    semear(m, empresa, { credencialCifrada: null, credencialFinal: null });
    semear(m, empresa, { tipo: 'demonstracao' });
    await expect(m.consultas.chaveParaVisao(ctx)).rejects.toMatchObject({ codigo: 'PROVEDOR_SEM_CHAVE' });
  });

  it('com global e própria presentes, usa a própria', async () => {
    const m = montar(false);
    semear(m, null, { credencialCifrada: m.cifra.cifrar('sk-da-upp') });
    semear(m, empresa);
    expect((await m.consultas.chaveParaVisao(ctx)).chave).toBe(SEGREDO);
  });

  it('chave própria ilegível dá PROVEDOR_CHAVE_ILEGIVEL, sem vazar o conteúdo e sem gastar a da Upp no lugar', async () => {
    const m = montar(false);
    semear(m, null);
    semear(m, empresa, { credencialCifrada: 'v1:a:b:c' });
    const erro = await m.consultas.chaveParaVisao(ctx).catch((e: unknown) => e);
    expect(erro).toMatchObject({ codigo: 'PROVEDOR_CHAVE_ILEGIVEL' });
    expect(String((erro as Error).message)).not.toContain('v1:a:b:c');
  });

  it('contexto sem tenant lança', async () => {
    const m = montar(false);
    await expect(m.consultas.chaveParaVisao(ContextoAcesso.sistema())).rejects.toThrow(/tenantId/);
  });
});

describe('SEC-3: a recusa não depende só do guard da rota', () => {
  const de = (papel: 'UPP' | 'UPP_SEM_ACESSO' | 'CLIENTE_LEITOR' | 'CLIENTE_GESTOR') =>
    ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Teste', tenantId: randomUUID(), papel, requestId: 'teste' });

  it.each(['UPP', 'UPP_SEM_ACESSO', 'CLIENTE_LEITOR'] as const)('papel %s recebe 403 ao criar, atualizar e remover, e nada é gravado', async (papel) => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, entrada);
    const antes = m.eventos.length;
    const c = de(papel);
    await expect((async () => m.criar.executar(c, entrada))()).rejects.toMatchObject({ status: 403 });
    await expect((async () => m.atualizar.executar(c, id, { nome: 'Outro' }))()).rejects.toMatchObject({ status: 403 });
    await expect((async () => m.remover.executar(c, id))()).rejects.toMatchObject({ status: 403 });
    expect(m.eventos).toHaveLength(antes);
    expect(m.repo.linhas.size).toBe(1);
    expect(m.repo.linhas.get(id)!.nome).toBe(entrada.nome);
  });

  it('a conta cliente gestora passa pela checagem de papel (o que decide depois é o dono do provedor)', async () => {
    const m = montar();
    await expect(m.criar.executar(de('CLIENTE_GESTOR'), entrada)).resolves.toBeDefined();
  });
});

describe('faixas do Modelo de IA na tela do provedor', () => {
  const modelos = [
    { id: 'gpt-6-luna', nome: 'GPT-6 Luna', esforcos: ['low', 'medium'] },
    { id: 'gpt-6.2-sol', nome: 'GPT-6.2 Sol', esforcos: ['low', 'medium'] },
  ];
  const faixas = {
    economica: { modelo: 'gpt-6-luna', esforco: 'low' },
    equilibrada: { modelo: 'gpt-6-luna', esforco: 'medium' },
    avancada: { modelo: 'gpt-6.2-sol', esforco: 'medium' },
  };

  it('criar sem faixas: o provedor nasce sem tabela', async () => {
    const m = montar();
    expect((await m.criar.executar(ctx, entrada)).faixas).toBeNull();
  });

  it('criar com faixas grava a tabela e ela volta na resposta e na visão do editor', async () => {
    const m = montar();
    const r = await m.criar.executar(ctx, { ...entrada, modelos, faixas });
    expect(r.faixas).toEqual(faixas);
    expect((await m.consultas.listarDisponiveis(ctx))[0]!.faixas).toEqual(faixas);
  });

  it('faixa que aponta para modelo fora do provedor é recusada, com o campo da faixa', async () => {
    const m = montar();
    await expect(m.criar.executar(ctx, { ...entrada, modelos, faixas: { ...faixas, avancada: { modelo: 'gpt-9', esforco: 'medium' } } })).rejects.toMatchObject({
      codigo: 'FAIXAS_INVALIDAS',
      campos: [{ campo: 'faixas.avancada' }],
    });
    expect(m.repo.linhas.size).toBe(0);
  });

  it('atualizar: a Upp troca a faixa sem tocar nos modelos, e a auditoria registra o campo (sem valor sensível)', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, { ...entrada, modelos, faixas });
    const nova = { ...faixas, avancada: { modelo: 'gpt-6.2-sol', esforco: 'low' } };
    const r = await m.atualizar.executar(ctx, id, { faixas: nova });
    expect(r.faixas).toEqual(nova);
    expect(m.eventos.at(-1)!.mudancas).toMatchObject({ campos: ['faixas'] });
  });

  it('atualizar: nível de raciocínio que o modelo não aceita é recusado', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, { ...entrada, modelos, faixas });
    await expect(m.atualizar.executar(ctx, id, { faixas: { ...faixas, economica: { modelo: 'gpt-6-luna', esforco: 'high' } } })).rejects.toMatchObject({ codigo: 'FAIXAS_INVALIDAS' });
    expect(m.repo.linhas.get(id)!.faixas).toEqual(faixas);
  });

  it('atualizar: tirar da lista um modelo que a tabela usa é recusado até a tabela mudar junto', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, { ...entrada, modelos, faixas });
    await expect(m.atualizar.executar(ctx, id, { modelos: [modelos[0]!] })).rejects.toMatchObject({ codigo: 'FAIXAS_INVALIDAS' });
    const so = { economica: faixas.economica, equilibrada: faixas.equilibrada, avancada: faixas.equilibrada };
    const r = await m.atualizar.executar(ctx, id, { modelos: [modelos[0]!], faixas: so });
    expect(r.modelos.map((x) => x.id)).toEqual(['gpt-6-luna']);
  });

  it('atualizar: null apaga a tabela; reenviar a mesma tabela não conta como alteração', async () => {
    const m = montar();
    const { id } = await m.criar.executar(ctx, { ...entrada, modelos, faixas });
    const antes = m.eventos.length;
    await m.atualizar.executar(ctx, id, { faixas });
    expect(m.eventos.length).toBe(antes);
    expect((await m.atualizar.executar(ctx, id, { faixas: null })).faixas).toBeNull();
  });
});

describe('chaveParaChecagem (mesma regra de chaveParaEmbedding; decisão do João, 21/12: a chave é a da Upp)', () => {
  const empresa = ctx.exigirTenant();

  function semear(m: ReturnType<typeof montar>, tenantId: string | null, extra: Partial<ProvedorArmazenado> = {}) {
    const p: ProvedorArmazenado = {
      id: randomUUID(), nome: 'p', tipo: 'openai', ativo: true, modelos: [], faixas: null, urlPrecos: '', tenantId,
      credencialCifrada: m.cifra.cifrar(SEGREDO), credencialFinal: '9876', criadoEm: new Date(), atualizadoEm: new Date(), ...extra,
    };
    m.repo.linhas.set(p.id, p);
    return p;
  }

  it('sem a chave da empresa, usa a global da Upp', async () => {
    const m = montar(false);
    const upp = semear(m, null, { credencialCifrada: m.cifra.cifrar('sk-da-upp') });
    expect(await m.consultas.chaveParaChecagem(ctx)).toMatchObject({ chave: 'sk-da-upp', provedorId: upp.id, chaveDaEmpresa: false });
  });

  it('com as duas, vale a mesma escolha de chaveParaEmbedding (a da empresa primeiro)', async () => {
    const m = montar(false);
    semear(m, null, { credencialCifrada: m.cifra.cifrar('sk-da-upp') });
    semear(m, empresa);
    const checagem = await m.consultas.chaveParaChecagem(ctx);
    const embedding = await m.consultas.chaveParaEmbedding(ctx);
    expect(checagem.chave).toBe(embedding.chave);
    expect(checagem.provedorId).toBe(embedding.provedorId);
  });

  it('sem nenhuma chave: erro de regra PROVEDOR_SEM_CHAVE, também em demonstração (a demonstração nem chama este método)', async () => {
    await expect(montar(false).consultas.chaveParaChecagem(ctx)).rejects.toMatchObject({ codigo: 'PROVEDOR_SEM_CHAVE' });
    await expect(montar(true).consultas.chaveParaChecagem(ctx)).rejects.toMatchObject({ codigo: 'PROVEDOR_SEM_CHAVE' });
  });

  it('provedor inativo, sem credencial ou de outro tipo não serve; chave ilegível dá PROVEDOR_CHAVE_ILEGIVEL sem vazar', async () => {
    const m = montar(false);
    semear(m, null, { ativo: false });
    semear(m, null, { credencialCifrada: null, credencialFinal: null });
    semear(m, null, { tipo: 'demonstracao' });
    await expect(m.consultas.chaveParaChecagem(ctx)).rejects.toMatchObject({ codigo: 'PROVEDOR_SEM_CHAVE' });
    const q = montar(false);
    semear(q, null, { credencialCifrada: 'v1:a:b:c' });
    const erro = await q.consultas.chaveParaChecagem(ctx).catch((e: unknown) => e);
    expect(erro).toMatchObject({ codigo: 'PROVEDOR_CHAVE_ILEGIVEL' });
    expect(String((erro as Error).message)).not.toContain('v1:a:b:c');
  });
});
