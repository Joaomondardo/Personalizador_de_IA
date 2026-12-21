import { describe, expect, it, vi } from 'vitest';
import { MAX_PAINEIS_CONFERIDOS, conferirDestinos, type ItemRef, type LeitorDestinosCanal } from '../domain/services/conferir-destinos';
import { validarPublicacao, type FatosValidacao } from '../domain/services/validacao-publicacao';
import { mascararValidacao } from '../application/use-cases/obter-validacao.use-case';
import { ConferidorDestinos } from '../application/services/conferidor-destinos';
import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { PerfilProjetado } from '../../perfis/application/api/perfis.api';
import { configPublicavel as configDeTeste } from './fixtures';

const com = (ativas: string[], acoes?: Record<string, unknown>) => configDeTeste({ habilidades: { ativas, ...(acoes ? { acoes } : {}) } as never });
const it_ = (id: string, nome = id): ItemRef => ({ id, nome });

interface Cenario {
  equipes?: ItemRef[] | Error;
  atendentes?: ItemRef[] | Error;
  etiquetas?: ItemRef[] | Error;
  paineis?: ItemRef[] | Error;
  detalhes?: Record<string, { etapas: ItemRef[]; motivosPerda: ItemRef[] } | Error>;
}
function leitorFalso(c: Cenario) {
  const listar = vi.fn(async (r: 'equipes' | 'atendentes' | 'etiquetas' | 'paineis') => {
    const v = c[r] ?? [];
    if (v instanceof Error) throw v;
    return v;
  });
  const painel = vi.fn(async (id: string) => {
    const v = c.detalhes?.[id];
    if (!v) throw new Error('painel não encontrado');
    if (v instanceof Error) throw v;
    return v;
  });
  return { listar, painel } satisfies LeitorDestinosCanal;
}

const CONFIG_COMPLETA = com(
  ['transferir_para_equipe', 'transferir_para_atendente', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'marcar_resultado_card'],
  {
    transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'eq-1', nome: 'Comercial' }, { chave: 'suporte', id: 'eq-2', nome: 'Suporte' }] },
    transferir_para_atendente: { destinos: [{ chave: 'ana', id: 'at-1', nome: 'Ana' }] },
    atualizar_contato: { etiquetas: [{ chave: 'vip', id: 'et-1', nome: 'VIP' }] },
    criar_card_crm: { painel: { id: 'p-1', nome: 'Vendas' }, etapas: [{ chave: 'novo', id: 'e-1', nome: 'Novo' }] },
    alterar_card_crm: { etapas: [{ chave: 'proposta', id: 'e-2', nome: 'Proposta' }] },
    marcar_resultado_card: { motivos: [{ chave: 'preco', id: 'm-1', nome: 'Preço' }] },
  },
);
const TUDO: Cenario = {
  equipes: [it_('eq-1'), it_('eq-2')],
  atendentes: [it_('at-1')],
  etiquetas: [it_('et-1')],
  paineis: [it_('p-1')],
  detalhes: { 'p-1': { etapas: [it_('e-1'), it_('e-2')], motivosPerda: [it_('m-1')] } },
};

describe('conferência dos ids no Uppchannel (3.2)', () => {
  it('tudo existe: nenhuma pendência, uma lista por tipo e um painel lido (não uma chamada por id)', async () => {
    const l = leitorFalso(TUDO);
    expect(await conferirDestinos(CONFIG_COMPLETA, l)).toEqual([]);
    expect(l.listar).toHaveBeenCalledTimes(4);
    expect(l.painel).toHaveBeenCalledTimes(1);
  });

  it('sem habilidades configuradas (ou desligadas): nada a conferir, nenhuma chamada', async () => {
    const l = leitorFalso(TUDO);
    expect(await conferirDestinos(com(['consultar_base']), l)).toEqual([]);
    expect(await conferirDestinos(com(['transferir_para_equipe'], { transferir_para_equipe: {} }), l)).toEqual([]);
    // Configurada, mas a habilidade não está ativa: não pesa.
    expect(await conferirDestinos(com(['consultar_base'], { transferir_para_equipe: { destinos: [{ chave: 'a', id: 'x', nome: 'A' }] } }), l)).toEqual([]);
    expect(l.listar).not.toHaveBeenCalled();
    expect(l.painel).not.toHaveBeenCalled();
  });

  it('um destino sumiu: pendência bloqueante em português, com habilidade e nome, sem id cru', async () => {
    const r = await conferirDestinos(CONFIG_COMPLETA, leitorFalso({ ...TUDO, equipes: [it_('eq-1')] }));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ habilidade: 'transferir_para_equipe', codigo: 'DESTINO_EQUIPE_INEXISTENTE', bloqueante: true });
    expect(r[0]!.mensagem).toBe('Na habilidade "Transferir para equipe", a equipe "Suporte" não existe mais no Uppchannel. Remova-a ou escolha outra.');
    expect(r[0]!.mensagem).not.toContain('eq-2');
  });

  it('vários itens sumidos na mesma habilidade viram uma só pendência no plural', async () => {
    const r = await conferirDestinos(CONFIG_COMPLETA, leitorFalso({ ...TUDO, equipes: [] }));
    expect(r).toHaveLength(1);
    expect(r[0]!.mensagem).toContain('as equipes "Comercial" e "Suporte" não existem mais');
  });

  it('atendente, etiqueta, painel e motivo de perda que sumiram', async () => {
    const r = await conferirDestinos(CONFIG_COMPLETA, leitorFalso({ ...TUDO, atendentes: [], etiquetas: [], detalhes: { 'p-1': { etapas: [it_('e-1'), it_('e-2')], motivosPerda: [] } } }));
    expect(r.map((p) => p.codigo).sort()).toEqual(['DESTINO_ATENDENTE_INEXISTENTE', 'ETIQUETA_INEXISTENTE', 'MOTIVO_PERDA_INEXISTENTE']);
    expect(r.every((p) => p.bloqueante)).toBe(true);
    const semPainel = await conferirDestinos(CONFIG_COMPLETA, leitorFalso({ ...TUDO, paineis: [it_('outro')], detalhes: { outro: { etapas: [it_('e-2')], motivosPerda: [it_('m-1')] } } }));
    expect(semPainel.map((p) => p.codigo)).toEqual(['PAINEL_CRM_INEXISTENTE']);
    expect(semPainel[0]!.mensagem).toBe('Na habilidade "Criar card no CRM", o painel "Vendas" não existe mais no Uppchannel. Escolha outro painel.');
  });

  it('etapa sumiu: do painel do criar card e da lista livre do mover card', async () => {
    const vazio = { 'p-1': { etapas: [], motivosPerda: [it_('m-1')] } };
    const r = await conferirDestinos(CONFIG_COMPLETA, leitorFalso({ ...TUDO, detalhes: vazio }));
    expect(r.map((p) => [p.habilidade, p.codigo, p.bloqueante])).toEqual(
      expect.arrayContaining([['criar_card_crm', 'ETAPA_CRM_INEXISTENTE', true], ['alterar_card_crm', 'ETAPA_CRM_INEXISTENTE', true]]),
    );
    expect(r).toHaveLength(2);
  });

  it('mover card sem painel de criação: procura a etapa nos painéis da empresa', async () => {
    const config = com(['alterar_card_crm'], { alterar_card_crm: { etapas: [{ chave: 'x', id: 'e-9', nome: 'Fechamento' }] } });
    const l = leitorFalso({ paineis: [it_('p-1'), it_('p-2')], detalhes: { 'p-1': { etapas: [it_('e-1')], motivosPerda: [] }, 'p-2': { etapas: [it_('e-9')], motivosPerda: [] } } });
    expect(await conferirDestinos(config, l)).toEqual([]);
    expect(l.painel).toHaveBeenCalledTimes(2);
    const sumiu = await conferirDestinos(config, leitorFalso({ paineis: [it_('p-1')], detalhes: { 'p-1': { etapas: [it_('e-1')], motivosPerda: [] } } }));
    expect(sumiu).toHaveLength(1);
    expect(sumiu[0]).toMatchObject({ codigo: 'ETAPA_CRM_INEXISTENTE', bloqueante: true });
  });

  it('empresa com painéis demais: lê só até o teto e o que não achar vira aviso, não bloqueio', async () => {
    const config = com(['alterar_card_crm'], { alterar_card_crm: { etapas: [{ chave: 'x', id: 'e-9', nome: 'Fechamento' }] } });
    const paineis = Array.from({ length: MAX_PAINEIS_CONFERIDOS + 5 }, (_, i) => it_(`p-${i}`));
    const detalhes = Object.fromEntries(paineis.map((p) => [p.id, { etapas: [it_('e-1')], motivosPerda: [] }]));
    const l = leitorFalso({ paineis, detalhes });
    const r = await conferirDestinos(config, l);
    expect(l.painel).toHaveBeenCalledTimes(MAX_PAINEIS_CONFERIDOS);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ codigo: 'DESTINOS_NAO_CONFERIDOS', bloqueante: false });
  });

  it('lista grande: confere 20 destinos com uma só chamada à lista', async () => {
    const destinos = Array.from({ length: 20 }, (_, i) => ({ chave: `eq_${i}`, id: `eq-${i}`, nome: `Equipe ${i}` }));
    const config = com(['transferir_para_equipe'], { transferir_para_equipe: { destinos } });
    const catalogo = Array.from({ length: 500 }, (_, i) => it_(`eq-${i}`));
    const l = leitorFalso({ equipes: catalogo });
    expect(await conferirDestinos(config, l)).toEqual([]);
    expect(l.listar).toHaveBeenCalledTimes(1);
    const r = await conferirDestinos(config, leitorFalso({ equipes: catalogo.filter((c) => c.id !== 'eq-7') }));
    expect(r).toHaveLength(1);
    expect(r[0]!.mensagem).toContain('"Equipe 7"');
  });

  it('canal fora do ar, sem token ou resposta inesperada: aviso não bloqueante por habilidade, nunca erro', async () => {
    const fora = new Error('503');
    const r = await conferirDestinos(CONFIG_COMPLETA, leitorFalso({ equipes: fora, atendentes: fora, etiquetas: fora, paineis: fora }));
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((p) => p.codigo === 'DESTINOS_NAO_CONFERIDOS' && !p.bloqueante)).toBe(true);
    expect(r.find((p) => p.habilidade === 'transferir_para_equipe')!.mensagem).toBe(
      'Não foi possível conferir no Uppchannel as equipes da habilidade "Transferir para equipe" agora. Isso não impede a publicação; confira depois.',
    );
    const inesperada = { listar: async () => ({ nada: true }) as never, painel: async () => ({}) as never };
    expect((await conferirDestinos(CONFIG_COMPLETA, inesperada)).every((p) => !p.bloqueante)).toBe(true);
  });

  it('falha só de um recurso: confere os outros e avisa só do que falhou', async () => {
    const r = await conferirDestinos(CONFIG_COMPLETA, leitorFalso({ ...TUDO, equipes: [], etiquetas: new Error('x') }));
    expect(r.map((p) => [p.habilidade, p.bloqueante])).toEqual(expect.arrayContaining([['transferir_para_equipe', true], ['atualizar_contato', false]]));
    expect(r).toHaveLength(2);
  });
});

describe('integração com a validação de publicação', () => {
  const fatos = (config = CONFIG_COMPLETA, destinosCanal?: FatosValidacao['destinosCanal']): FatosValidacao => ({
    status: 'RASCUNHO', config, pendenciasOpcao: [], basesSemItemPronto: [], totalVinculos: 1, canalConfigurado: true, testeValido: true, ...(destinosCanal ? { destinosCanal } : {}),
  });

  it('destino sumido bloqueia testar e publicar na etapa de habilidades; aviso não bloqueia', async () => {
    const sumiu = await conferirDestinos(CONFIG_COMPLETA, leitorFalso({ ...TUDO, equipes: [it_('eq-1')] }));
    const v = validarPublicacao(fatos(CONFIG_COMPLETA, sumiu));
    expect(v.podePublicar).toBe(false);
    expect(v.podeTestar).toBe(false);
    const etapa = v.etapas.find((e) => e.id === 'habilidades')!;
    expect(etapa.ok).toBe(false);
    expect(etapa.pendencias[0]).toMatchObject({ campo: 'habilidades.acoes', codigo: 'DESTINO_EQUIPE_INEXISTENTE', bloqueia: 'teste_e_publicacao', referencia: 'transferir_para_equipe' });

    const aviso = await conferirDestinos(CONFIG_COMPLETA, leitorFalso({ ...TUDO, equipes: new Error('x') }));
    const va = validarPublicacao(fatos(CONFIG_COMPLETA, aviso));
    expect(va.podePublicar).toBe(true);
    expect(va.etapas.flatMap((e) => e.pendencias).some((p) => p.codigo === 'DESTINOS_NAO_CONFERIDOS' && !p.bloqueia)).toBe(true);
  });

  it('cliente que não vê a habilidade recebe a mensagem genérica, sem nome do destino (SEC-08)', async () => {
    const sumiu = await conferirDestinos(CONFIG_COMPLETA, leitorFalso({ ...TUDO, equipes: [] }));
    const v = validarPublicacao(fatos(CONFIG_COMPLETA, sumiu));
    const perfil = { permissoes: { 'habilidades.acoes': 'edicao' }, habilidades: { atualizar_contato: 'edicao' } } as unknown as PerfilProjetado;
    const m = mascararValidacao(v, perfil, false);
    const p = m.etapas.flatMap((e) => e.pendencias).find((x) => x.bloqueia)!;
    expect(p.codigo).toBe('CONFIGURACAO_INTERNA');
    expect(JSON.stringify(m)).not.toContain('Comercial');
    expect(mascararValidacao(v, perfil, true)).toBe(v);
  });
});

describe('ConferidorDestinos (leitor do canal com limite de tempo)', () => {
  const ctx = {} as ContextoAcesso;
  const config = com(['transferir_para_equipe'], { transferir_para_equipe: { destinos: [{ chave: 'a', id: 'eq-1', nome: 'Comercial' }] } });

  it('usa a lista do canal e acusa o destino que sumiu', async () => {
    const canais = { listarCatalogo: vi.fn(async () => ({ itens: [{ id: 'eq-9', nome: 'Outra' }] })), obterPainelCrm: vi.fn() };
    const r = await new ConferidorDestinos(canais as never).conferir(ctx, config);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ codigo: 'DESTINO_EQUIPE_INEXISTENTE', bloqueante: true });
    expect(canais.listarCatalogo).toHaveBeenCalledTimes(1);
  });

  it('canal indisponível (503) vira aviso', async () => {
    const canais = { listarCatalogo: vi.fn(async () => { throw new Error('503'); }), obterPainelCrm: vi.fn() };
    const r = await new ConferidorDestinos(canais as never).conferir(ctx, config);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ codigo: 'DESTINOS_NAO_CONFERIDOS', bloqueante: false });
  });

  it('canal lento passa do limite de tempo: aviso, sem esperar o canal', async () => {
    const canais = { listarCatalogo: vi.fn(() => new Promise(() => undefined)), obterPainelCrm: vi.fn() };
    const inicio = Date.now();
    const r = await new ConferidorDestinos(canais as never).conferir(ctx, config, 30);
    expect(Date.now() - inicio).toBeLessThan(1000);
    expect(r[0]).toMatchObject({ codigo: 'DESTINOS_NAO_CONFERIDOS', bloqueante: false });
  });

  it('sem nada configurado não chama o canal', async () => {
    const canais = { listarCatalogo: vi.fn(), obterPainelCrm: vi.fn() };
    expect(await new ConferidorDestinos(canais as never).conferir(ctx, com(['consultar_base']))).toEqual([]);
    expect(canais.listarCatalogo).not.toHaveBeenCalled();
  });
});
