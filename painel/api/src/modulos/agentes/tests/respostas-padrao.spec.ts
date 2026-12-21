// PASSO 2 (João, 21/12/2026): "Respostas padrão". Temas a evitar e "Sempre mencionar" na etapa Regras (dev-364-regras.md, item 69 do Luciano).
// Função pura: a pendência TEMAS_SEM_TRANSFERENCIA, o que a transferência "válida" exige, o prompt e o hash.
import { describe, expect, it } from 'vitest';
import { normalizarConfig } from '../domain/config-padrao';
import { configParaHash, hashRascunho } from '../domain/hash';
import { compilarPrompt, identidadeDeComportamento } from '../domain/services/prompt-compiler';
import { transferenciaValida } from '../domain/services/transferencia-valida';
import { validarPublicacao, type FatosValidacao } from '../domain/services/validacao-publicacao';
import { textosDoCliente } from '../domain/services/estimativa-consumo';
import { configDeTeste, configPublicavel, entradaDeTeste } from './fixtures';

const COM_TRANSFERIR = ['consultar_contato', 'consultar_base', 'transferir_para_equipe'];
const temas = ['negociação de dívida', 'política'];
const mencionar = ['frete grátis acima de R$ 200'];
const regras = (r: Partial<{ cliente: string[]; temasEvitar: string[]; informacoesMencionar: string[] }>) => ({ cliente: [], conduta: [], ...r });
const prompt = (extra: Parameters<typeof configDeTeste>[0]) => compilarPrompt(entradaDeTeste(configDeTeste(extra))).prompt;

describe('pendência TEMAS_SEM_TRANSFERENCIA', () => {
  const base: FatosValidacao = { status: 'RASCUNHO', config: configPublicavel(), pendenciasOpcao: [], basesSemItemPronto: [], totalVinculos: 1, canalConfigurado: true, testeValido: true };
  const doTema = (f: FatosValidacao) =>
    validarPublicacao(f).etapas.flatMap((e) => e.pendencias.map((p) => ({ ...p, etapaDaLista: e.id }))).filter((p) => p.codigo === 'TEMAS_SEM_TRANSFERENCIA');

  it('temas cadastrados e transferência inválida: pendência na etapa regras, campo regras.temasEvitar, só a publicação', () => {
    const f = { ...base, temasEvitar: 2, transferenciaValida: false };
    const [p] = doTema(f);
    expect([p?.etapaDaLista, p?.etapa, p?.campo, p?.bloqueia]).toEqual(['regras', 'regras', 'regras.temasEvitar', 'publicacao']);
    const r = validarPublicacao(f);
    expect(r.podePublicar).toBe(false);
    expect(r.podeTestar).toBe(true);
  });

  it('transferência válida, ou nenhum tema: sem pendência', () => {
    expect(doTema({ ...base, temasEvitar: 2, transferenciaValida: true })).toEqual([]);
    expect(doTema({ ...base, temasEvitar: 0, transferenciaValida: false })).toEqual([]);
    expect(doTema(base)).toEqual([]);
  });

  it('é a única coisa que bloqueia: sem ela, o agente publica', () => {
    expect(validarPublicacao({ ...base, temasEvitar: 2, transferenciaValida: true }).podePublicar).toBe(true);
    expect(validarPublicacao({ ...base, temasEvitar: 2, transferenciaValida: false }).podePublicar).toBe(false);
  });
});

describe('transferência válida = permitida no catálogo E ligada no agente E com destino válido', () => {
  const perfil = { habilidades: { transferir_para_equipe: 'edicao', transferir_para_atendente: 'oculto' } } as const;
  it('permitida, ligada e sem destino quebrado: vale', () => {
    expect(transferenciaValida(['transferir_para_equipe'], perfil, [])).toBe(true);
  });
  it('desligada no agente: não vale', () => {
    expect(transferenciaValida(['consultar_base'], perfil, [])).toBe(false);
  });
  it('ligada, mas o catálogo não permite (oculta ou ausente): não vale', () => {
    expect(transferenciaValida(['transferir_para_atendente'], perfil, [])).toBe(false);
    expect(transferenciaValida(['transferir_para_equipe'], { habilidades: {} }, [])).toBe(false);
  });
  it('destino que sumiu do canal bloqueia a habilidade: não vale; outra habilidade ligada com destino bom vale', () => {
    const quebrado = [{ habilidade: 'transferir_para_equipe', codigo: 'DESTINO_EQUIPE_INEXISTENTE', mensagem: 'x', bloqueante: true }];
    expect(transferenciaValida(['transferir_para_equipe'], perfil, quebrado)).toBe(false);
    const dois = { habilidades: { transferir_para_equipe: 'edicao', transferir_para_atendente: 'edicao' } } as const;
    expect(transferenciaValida(['transferir_para_equipe', 'transferir_para_atendente'], dois, quebrado)).toBe(true);
  });
  it('canal fora do ar (aviso, não bloqueante) não derruba a transferência', () => {
    const aviso = [{ habilidade: 'transferir_para_equipe', codigo: 'DESTINOS_NAO_CONFERIDOS', mensagem: 'x', bloqueante: false }];
    expect(transferenciaValida(['transferir_para_equipe'], perfil, aviso)).toBe(true);
  });
});

describe('prompt: temas a evitar e sempre mencionar', () => {
  it('listas vazias não geram linha nem instrução, e o prompt é igual ao de antes dos campos', () => {
    const antes = prompt({ habilidades: { ativas: COM_TRANSFERIR } });
    const vazias = prompt({ habilidades: { ativas: COM_TRANSFERIR }, regras: regras({ cliente: ['Nunca ofereça desconto.'], temasEvitar: [], informacoesMencionar: [] }) });
    expect(vazias).toBe(prompt({ habilidades: { ativas: COM_TRANSFERIR }, regras: regras({ cliente: ['Nunca ofereça desconto.'] }) }));
    expect(vazias).not.toContain('Temas a evitar');
    expect(vazias).not.toContain('Sempre mencionar');
    expect(antes).not.toContain('assuntos que você não deve responder');
  });

  it('temas cheios com a transferência ligada: instrução curta + lista delimitada como texto do cliente', () => {
    const p = prompt({ habilidades: { ativas: COM_TRANSFERIR }, regras: regras({ temasEvitar: temas }) });
    expect(p).toContain('Temas a evitar');
    expect(p).toContain('não trate do assunto');
    expect(p).toContain('transfira');
    expect(p).toContain('- negociação de dívida');
    expect(p).toContain('- política');
  });

  it('transferência desligada: os temas não entram (não há como transferir) e o resto do prompt não muda', () => {
    const desligada = prompt({ habilidades: { ativas: ['consultar_base'] }, regras: regras({ temasEvitar: temas }) });
    expect(desligada).not.toContain('negociação de dívida');
    expect(desligada).toBe(prompt({ habilidades: { ativas: ['consultar_base'] }, regras: regras({}) }));
  });

  it('sempre mencionar: entra com a instrução "quando o assunto for relacionado", com ou sem transferência', () => {
    for (const ativas of [COM_TRANSFERIR, ['consultar_base']]) {
      const p = prompt({ habilidades: { ativas }, regras: regras({ informacoesMencionar: mencionar }) });
      expect(p).toContain('Sempre mencionar');
      expect(p).toContain('relação');
      expect(p).toContain('- frete grátis acima de R$ 200');
    }
  });

  it('o texto do cliente é neutralizado (não fecha o delimitador) e item vazio é ignorado', () => {
    const p = prompt({ habilidades: { ativas: COM_TRANSFERIR }, regras: regras({ temasEvitar: ['   ', 'assunto'] }) });
    expect(p).toContain('- assunto');
    expect(p).not.toMatch(/^- *$/m);
  });

  it('listas cheias dentro do bloco das regras do cliente, depois das regras adicionais', () => {
    const p = prompt({ habilidades: { ativas: COM_TRANSFERIR }, regras: regras({ cliente: ['R1'], temasEvitar: temas, informacoesMencionar: mencionar }) });
    const i = (t: string) => p.indexOf(t);
    expect(i('- R1')).toBeGreaterThan(-1);
    expect(i('Temas a evitar')).toBeGreaterThan(i('- R1'));
    expect(i('Sempre mencionar')).toBeGreaterThan(i('Temas a evitar'));
  });

  it('as listas mudam a identidade de comportamento (prompt desatualizado), e as vazias não', () => {
    const id = (r: Parameters<typeof regras>[0]) => identidadeDeComportamento(entradaDeTeste(configDeTeste({ habilidades: { ativas: COM_TRANSFERIR }, regras: regras({ cliente: ['R1'], ...r }) })));
    expect(id({ temasEvitar: temas })).not.toBe(id({}));
    expect(id({ informacoesMencionar: mencionar })).not.toBe(id({}));
    expect(id({ temasEvitar: [], informacoesMencionar: [] })).toBe(id({}));
  });

  it('custo em tokens: só as duas instruções fixas, e só quando a lista não é vazia', () => {
    const base = prompt({ habilidades: { ativas: COM_TRANSFERIR }, regras: regras({ cliente: ['R1'] }) });
    const comTemas = prompt({ habilidades: { ativas: COM_TRANSFERIR }, regras: regras({ cliente: ['R1'], temasEvitar: ['x'] }) });
    const comMencionar = prompt({ habilidades: { ativas: COM_TRANSFERIR }, regras: regras({ cliente: ['R1'], informacoesMencionar: ['x'] }) });
    // Cada instrução fixa fica curta (a medida em tokens está no PR): até 330 caracteres por bloco, incluindo título e marcadores.
    expect(comTemas.length - base.length).toBeLessThan(330);
    expect(comMencionar.length - base.length).toBeLessThan(330);
  });
});

describe('hash e estimativa', () => {
  it('config antiga (sem os campos) e config com as listas vazias têm o mesmo hash: agente já salvo não vira "alterado"', () => {
    const antiga = { regras: { cliente: ['R1'], conduta: ['direta'] } };
    const nova = { regras: { cliente: ['R1'], conduta: ['direta'], temasEvitar: [], informacoesMencionar: [] } };
    expect(hashRascunho(nova, [])).toBe(hashRascunho(antiga, []));
    expect(JSON.stringify(configParaHash(nova))).not.toContain('temasEvitar');
  });

  it('listas com itens entram no hash', () => {
    const a = { regras: { cliente: [], temasEvitar: ['x'] } };
    expect(hashRascunho(a, [])).not.toBe(hashRascunho({ regras: { cliente: [] } }, []));
    expect(hashRascunho(a, [])).not.toBe(hashRascunho({ regras: { cliente: [], informacoesMencionar: ['x'] } }, []));
  });

  it('o rascunho antigo, sem os campos, ganha as duas listas vazias ao normalizar', () => {
    const c = normalizarConfig({ regras: { cliente: ['R1'], conduta: ['direta'] } });
    expect(c.regras.temasEvitar).toEqual([]);
    expect(c.regras.informacoesMencionar).toEqual([]);
  });

  it('a estimativa conta os dois campos', () => {
    const c = configDeTeste({ regras: regras({ temasEvitar: ['a'], informacoesMencionar: ['b'] }) });
    const campos = textosDoCliente(c).map((t) => t.campo);
    expect(campos).toContain('regras.temasEvitar');
    expect(campos).toContain('regras.informacoesMencionar');
  });
});
