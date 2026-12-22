import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import type { CifraCredenciais } from '../../../compartilhado/infrastructure/cifra';
import { ConsultarProvedoresUseCase } from '../application/use-cases/consultar-provedores.use-case';
import type { ModeloProvedor, ProvedorArmazenado } from '../domain/provedor';

const tenant = randomUUID();
const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'G', tenantId: tenant, papel: 'CLIENTE_GESTOR', requestId: 'r' });
const modelo = (id: string, extra: Partial<ModeloProvedor> = {}): ModeloProvedor => ({ id, nome: id, raciocinio: false, esforcos: [], formatacao: false, ...extra });
const prov = (nome: string, tenantId: string | null, modelos: ModeloProvedor[], credencial: string | null = 'v1:segredo-cifrado'): ProvedorArmazenado => ({
  id: randomUUID(), nome, tipo: 'openai', ativo: true, modelos, faixas: null, urlPrecos: '', credencialCifrada: credencial, credencialFinal: credencial ? 'abcd' : null, tenantId, criadoEm: new Date(), atualizadoEm: new Date(),
});
const montar = (ativos: ProvedorArmazenado[], demonstracao = false) =>
  new ConsultarProvedoresUseCase(
    { listarAtivos: async () => ativos } as never,
    { MODO_DEMONSTRACAO: demonstracao } as unknown as Ambiente,
    { decifrar: (t: string) => `chave-de-${t}` } as unknown as CifraCredenciais,
  );

describe('provedorParaRespostaDeBase (Testar base)', () => {
  it('modelo recomendado (formatacao) do catálogo; de raciocínio: esforço low e sem temperatura', async () => {
    const p = prov('Empresa', tenant, [modelo('gpt-5'), modelo('gpt-5-mini', { raciocinio: true, esforcos: ['medium', 'low', 'high'], formatacao: true })]);
    expect(await montar([p]).provedorParaRespostaDeBase(ctx)).toEqual({ provedorId: p.id, nome: 'Empresa', tipo: 'openai', modelo: 'gpt-5-mini', esforco: 'low', temperatura: null });
  });

  it('sem modelo recomendado usa o primeiro; sem low usa o primeiro esforço; modelo comum: temperatura 0 e sem esforço', async () => {
    const semFlag = prov('A', tenant, [modelo('primeiro', { raciocinio: true, esforcos: ['medium', 'high'] }), modelo('segundo')]);
    expect(await montar([semFlag]).provedorParaRespostaDeBase(ctx)).toMatchObject({ modelo: 'primeiro', esforco: 'medium', temperatura: null });
    const comum = prov('B', tenant, [modelo('gpt-4.1-mini', { formatacao: true })]);
    expect(await montar([comum]).provedorParaRespostaDeBase(ctx)).toMatchObject({ modelo: 'gpt-4.1-mini', esforco: null, temperatura: 0 });
  });

  it('o provedor é o mesmo da chave de embedding: o da empresa antes do da Upp; nunca sem chave', async () => {
    const upp = prov('Upp', null, [modelo('m-upp')]);
    const empresa = prov('Empresa', tenant, [modelo('m-empresa')]);
    const semChave = prov('Sem chave', tenant, [modelo('m-sem')], null);
    const uc = montar([upp, semChave, empresa]);
    expect((await uc.provedorParaRespostaDeBase(ctx))?.provedorId).toBe(empresa.id);
    expect((await montar([upp, semChave]).provedorParaRespostaDeBase(ctx))?.provedorId).toBe(upp.id);
    // chaveParaEmbedding continua igual: decifra a chave do provedor da empresa.
    expect(await uc.chaveParaEmbedding(ctx)).toMatchObject({ modelo: 'text-embedding-3-small', chave: 'chave-de-v1:segredo-cifrado' });
  });

  it('quem testa é da Upp: só a chave da Upp, mesmo se a empresa tem a própria; sem ela, null', async () => {
    const upp = prov('Upp', null, [modelo('m-upp')]);
    const empresa = prov('Empresa', tenant, [modelo('m-empresa')]);
    for (const papel of ['MASTER', 'UPP'] as const) {
      const daUpp = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Pessoa', tenantId: randomUUID(), papel, requestId: 'r' }).paraTenant(tenant);
      expect((await montar([empresa, upp]).provedorParaRespostaDeBase(daUpp))?.provedorId, papel).toBe(upp.id);
      expect(await montar([empresa]).provedorParaRespostaDeBase(daUpp), papel).toBeNull();
    }
  });

  it('sem chave: null, ou o provedor de demonstração só com MODO_DEMONSTRACAO; catálogo vazio = sem provedor', async () => {
    expect(await montar([prov('Sem chave', tenant, [modelo('m')], null)]).provedorParaRespostaDeBase(ctx)).toBeNull();
    expect(await montar([], true).provedorParaRespostaDeBase(ctx)).toEqual({ provedorId: null, nome: 'Demonstração', tipo: 'demonstracao', modelo: 'demonstracao', esforco: null, temperatura: null });
    expect(await montar([prov('Vazio', tenant, [])]).provedorParaRespostaDeBase(ctx)).toBeNull();
  });

  it('nunca devolve a credencial', async () => {
    const p = prov('Empresa', tenant, [modelo('m')]);
    const r = JSON.stringify(await montar([p]).provedorParaRespostaDeBase(ctx));
    expect(r).not.toContain('segredo');
    expect(r).not.toContain('abcd');
  });
});
