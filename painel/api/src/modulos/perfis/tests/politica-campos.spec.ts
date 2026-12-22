import { describe, expect, it } from 'vitest';
import type { PapelContexto } from '../../../compartilhado/domain/papeis';
import { CAMPOS_PERMISSAO, CAMPOS_SO_DA_UPP } from '../domain/campos';
import type { ViolacaoPatch } from '../domain/perfil';
import {
  aplicarPatch,
  nivelDaHabilidade,
  nivelDoCampo,
  nivelEfetivoCampo,
  projetarConfig,
  projetarParaPapel,
  validarPatch as validarPatchDominio,
} from '../domain/services/politica-campos';
import { configBase, perfilBase } from './fixtures';

const CLIENTES: PapelContexto[] = ['CLIENTE_GESTOR', 'CLIENTE_LEITOR', 'SISTEMA'];
const UPP: PapelContexto[] = ['MASTER', 'UPP'];

/** `atual` é obrigatório no domínio; os testes que não dependem dele passam a config vazia (nenhuma habilidade ativa antes). */
const validarPatch = (perfil: Parameters<typeof validarPatchDominio>[0], papel: PapelContexto, patch: Record<string, unknown>, atual: Record<string, unknown> = {}) =>
  validarPatchDominio(perfil, papel, patch, atual);

/** Temperatura, instruções, teto, memória e formatação só a conta Upp edita (retorno do Luciano de 19/12); o resto é testado como cliente. */
const papelQueEdita = (campo: string): PapelContexto => ((CAMPOS_SO_DA_UPP as readonly string[]).includes(campo) ? 'UPP' : 'CLIENTE_GESTOR');

function violacoes(r: ReturnType<typeof validarPatch>): ViolacaoPatch[] {
  return r.ok ? [] : r.violacoes;
}

describe('níveis', () => {
  it('campo ausente, nível desconhecido ou herdado do protótipo vale oculto', () => {
    const p = perfilBase();
    delete p.permissoes['objetivo.respostas'];
    (p.permissoes as Record<string, unknown>)['problemas.mensagem'] = 'admin';
    expect(nivelDoCampo(p, 'objetivo.respostas')).toBe('oculto');
    expect(nivelDoCampo(p, 'problemas.mensagem')).toBe('oculto');
    expect(nivelDoCampo(p, 'constructor')).toBe('oculto');
    expect(nivelDoCampo(p, 'nao.existe')).toBe('oculto');
  });

  it.each(UPP)('%s edita tudo, mesmo o oculto', (papel) => {
    const p = perfilBase({ 'objetivo.respostas': 'oculto' });
    expect(nivelEfetivoCampo(p, papel, 'objetivo.respostas')).toBe('edicao');
  });

  it('cada nível × papel de cliente', () => {
    const p = perfilBase({ 'objetivo.respostas': 'oculto', 'problemas.mensagem': 'leitura' });
    expect(nivelEfetivoCampo(p, 'CLIENTE_GESTOR', 'objetivo.respostas')).toBe('oculto');
    expect(nivelEfetivoCampo(p, 'CLIENTE_GESTOR', 'problemas.mensagem')).toBe('leitura');
    expect(nivelEfetivoCampo(p, 'CLIENTE_GESTOR', 'tom.preset')).toBe('edicao');
    for (const papel of ['CLIENTE_LEITOR', 'SISTEMA'] as const) {
      expect(nivelEfetivoCampo(p, papel, 'objetivo.respostas')).toBe('oculto');
      expect(nivelEfetivoCampo(p, papel, 'problemas.mensagem')).toBe('leitura');
      expect(nivelEfetivoCampo(p, papel, 'tom.preset')).toBe('leitura');
    }
  });

  it('o nível da habilidade é o menor entre o dela e o de habilidades.ativas', () => {
    const base = { consultar_base: 'edicao', consultar_contato: 'leitura' } as const;
    expect(nivelDaHabilidade(perfilBase({}, base), 'consultar_base')).toBe('edicao');
    expect(nivelDaHabilidade(perfilBase({ 'habilidades.ativas': 'leitura' }, base), 'consultar_base')).toBe('leitura');
    expect(nivelDaHabilidade(perfilBase({ 'habilidades.ativas': 'oculto' }, base), 'consultar_base')).toBe('oculto');
    expect(nivelDaHabilidade(perfilBase({}, base), 'consultar_contato')).toBe('leitura');
    expect(nivelDaHabilidade(perfilBase({}, base), 'desconhecida')).toBe('oculto');
  });
});

describe('só a conta Upp mexe em temperatura, instruções, teto, memória e formatação (retorno do Luciano de 19/12)', () => {
  it('cobre exatamente essas folhas', () => {
    expect([...CAMPOS_SO_DA_UPP].sort()).toEqual(['formatacao.instrucoes', 'formatacao.limiteTokens', 'formatacao.modelo', 'ia.instrucoes', 'ia.temperatura', 'ia.tetoTokens', 'memoria.modo']);
  });

  it.each(CLIENTES)('%s não vê nem edita nenhuma, mesmo com `edicao` gravado no perfil; o modelo e o nível de raciocínio continuam do perfil', (papel) => {
    const p = perfilBase();
    for (const campo of CAMPOS_SO_DA_UPP) {
      expect(p.permissoes[campo], campo).toBe('edicao');
      expect(nivelEfetivoCampo(p, papel, campo), campo).toBe('oculto');
      expect(violacoes(validarPatch(p, papel, { [campo]: null })), campo).toEqual([{ campo, motivo: 'OCULTO' }]);
    }
    const projetado = projetarParaPapel(p, papel);
    for (const campo of CAMPOS_SO_DA_UPP) expect(projetado.permissoes).not.toHaveProperty([campo]);
    expect(projetado.permissoes['ia.modelo']).toBe(papel === 'CLIENTE_GESTOR' ? 'edicao' : 'leitura');
    expect(nivelEfetivoCampo(p, papel, 'ia.esforco')).toBe(papel === 'CLIENTE_GESTOR' ? 'edicao' : 'leitura');
  });

  it.each(UPP)('%s continua vendo e editando todas', (papel) => {
    const p = perfilBase(Object.fromEntries(CAMPOS_SO_DA_UPP.map((c) => [c, 'oculto'])));
    for (const campo of CAMPOS_SO_DA_UPP) expect(projetarParaPapel(p, papel).permissoes[campo], campo).toBe('edicao');
  });
});

describe('projetarParaPapel', () => {
  const perfil = perfilBase(
    { 'objetivo.respostas': 'oculto', 'problemas.mensagem': 'leitura', 'ia.modelo': 'oculto' },
    { consultar_contato: 'oculto', transferir_para_equipe: 'leitura' },
  );

  it.each(UPP)('%s vê tudo como edição, com todas as regras e limites', (papel) => {
    const p = projetarParaPapel(perfil, papel);
    expect(Object.keys(p.permissoes).sort()).toEqual([...CAMPOS_PERMISSAO].sort());
    expect(new Set(Object.values(p.permissoes))).toEqual(new Set(['edicao']));
    expect(p.regrasVisiveis).toHaveLength(4);
    expect(Object.keys(p.habilidades).sort()).toEqual(Object.keys(perfil.habilidades).sort());
    expect(p.limites).toEqual(perfil.limites);
  });

  it.each(UPP)('%s sabe quais campos o cliente não vê, inclusive os que são sempre da Upp', (papel) => {
    const { ocultosAoCliente } = projetarParaPapel(perfil, papel);
    expect(ocultosAoCliente).toEqual(expect.arrayContaining(['objetivo.respostas', 'ia.modelo', ...CAMPOS_SO_DA_UPP]));
    expect(ocultosAoCliente).not.toContain('problemas.mensagem');
    expect(ocultosAoCliente).not.toContain('tom.preset');
  });

  it.each(CLIENTES)('%s não recebe essa lista', (papel) => {
    expect(projetarParaPapel(perfil, papel)).not.toHaveProperty('ocultosAoCliente');
  });

  it('o cliente não recebe campos ocultos e recebe a leitura marcada', () => {
    const p = projetarParaPapel(perfil, 'CLIENTE_GESTOR');
    expect(p.permissoes).not.toHaveProperty(['objetivo.respostas']);
    expect(p.permissoes).not.toHaveProperty(['ia.modelo']);
    expect(p.permissoes['problemas.mensagem']).toBe('leitura');
    expect(p.permissoes['tom.preset']).toBe('edicao');
    expect(p.habilidades).toEqual({ consultar_base: 'edicao', transferir_para_equipe: 'leitura', concluir_atendimento: 'edicao' });
    expect(JSON.stringify(p)).not.toContain('oculto');
  });

  it('só as regras visíveis chegam ao cliente', () => {
    const p = projetarParaPapel(perfil, 'CLIENTE_GESTOR');
    expect(p.regrasVisiveis.map((r) => r.id)).toEqual(['idioma', 'objetividade']);
  });

  it('não vaza limite de campo oculto, mas mantém o tamanho da resposta com a regra de objetividade visível', () => {
    const p = projetarParaPapel(perfil, 'CLIENTE_GESTOR');
    expect(p.limites).not.toHaveProperty(['objetivo.respostas']);
    expect(p.limites['problemas.mensagem']).toBe(40);
    expect(p.limites['resposta.tamanhoMaximo']).toBe(500);
  });

  it('sem a regra de objetividade visível, o tamanho da resposta não sai', () => {
    const p = perfilBase({}, {}, {
      regrasProtegidas: perfil.regrasProtegidas.map((r) => (r.id === 'objetividade' ? { ...r, visivelCliente: false } : r)),
    });
    expect(projetarParaPapel(p, 'CLIENTE_GESTOR').limites).not.toHaveProperty(['resposta.tamanhoMaximo']);
  });

  it.each(['CLIENTE_LEITOR', 'SISTEMA'] as const)('%s: edição vira leitura em tudo', (papel) => {
    const p = projetarParaPapel(perfil, papel);
    expect(new Set(Object.values(p.permissoes))).toEqual(new Set(['leitura']));
    expect(new Set(Object.values(p.habilidades))).toEqual(new Set(['leitura']));
    expect(p.permissoes).not.toHaveProperty(['objetivo.respostas']);
  });

  it('habilidades.ativas oculta esconde todas as habilidades', () => {
    expect(projetarParaPapel(perfilBase({ 'habilidades.ativas': 'oculto' }), 'CLIENTE_GESTOR').habilidades).toEqual({});
  });

  it('não altera o perfil recebido', () => {
    const copia = JSON.stringify(perfil);
    projetarParaPapel(perfil, 'CLIENTE_GESTOR');
    expect(JSON.stringify(perfil)).toBe(copia);
  });
});

describe('projetarConfig', () => {
  it.each(UPP)('%s recebe a config inteira (cópia)', (papel) => {
    const config = configBase();
    const saida = projetarConfig(perfilBase({ 'objetivo.respostas': 'oculto' }), papel, config);
    expect(saida).toEqual(config);
    expect(saida).not.toBe(config);
  });

  it('remove campos ocultos e seções que ficaram vazias', () => {
    const p = perfilBase({
      'objetivo.respostas': 'oculto', 'ia.modelo': 'oculto', 'ia.instrucoes': 'oculto',
      'problemas.mensagem': 'oculto',
    });
    const saida = projetarConfig(p, 'CLIENTE_GESTOR', configBase()) as Record<string, Record<string, unknown>>;
    expect(saida.objetivo).toEqual({ id: null });
    expect(saida.tom).toHaveProperty('preset');
    expect(saida.ia).not.toHaveProperty('modelo');
    expect(saida.ia).not.toHaveProperty('instrucoes');
    // Teto de tokens é só da Upp: o cliente nunca o recebe, mesmo com `edicao` gravado no perfil.
    expect(saida.ia).not.toHaveProperty('tetoTokens');
    expect(saida).not.toHaveProperty('problemas');
  });

  it('mantém o conteúdo de campos em leitura', () => {
    const saida = projetarConfig(perfilBase({ 'problemas.mensagem': 'leitura' }), 'CLIENTE_LEITOR', { ...configBase(), problemas: { mensagem: 'Roteiro' } }) as Record<string, Record<string, unknown>>;
    expect(saida.problemas?.mensagem).toBe('Roteiro');
  });

  it('tira as habilidades ocultas de habilidades.ativas e mantém as demais', () => {
    const p = perfilBase({}, { consultar_contato: 'oculto' });
    const saida = projetarConfig(p, 'CLIENTE_GESTOR', configBase()) as { habilidades: { ativas: string[] } };
    expect(saida.habilidades.ativas).toEqual(['consultar_base', 'transferir_para_equipe']);
  });

  it('habilidade fora do mapa do perfil conta como oculta', () => {
    const config = configBase();
    (config.habilidades as { ativas: string[] }).ativas.push('acionar_api');
    const saida = projetarConfig(perfilBase(), 'CLIENTE_GESTOR', config) as { habilidades: { ativas: string[] } };
    expect(saida.habilidades.ativas).not.toContain('acionar_api');
  });

  it('habilidades.ativas oculta some inteira', () => {
    const saida = projetarConfig(perfilBase({ 'habilidades.ativas': 'oculto' }), 'CLIENTE_GESTOR', configBase());
    expect(saida).not.toHaveProperty('habilidades');
  });

  it('descarta chaves fora das folhas conhecidas (lista de permitidos)', () => {
    const config = { ...configBase(), segredo: 'x', ia: { ...(configBase().ia as object), campoDesconhecido: 1 } };
    const saida = JSON.stringify(projetarConfig(perfilBase(), 'CLIENTE_GESTOR', config));
    expect(saida).not.toContain('segredo');
    expect(saida).not.toContain('campoDesconhecido');
  });

  it('regrasProtegidas na config mantém só as regras visíveis do perfil', () => {
    const config = {
      ...configBase(),
      regrasProtegidas: [
        { id: 'idioma', texto: 'a' }, { id: 'sem-invencao', texto: 'b' }, { id: 'inventada', texto: 'c' },
      ],
    };
    const saida = projetarConfig(perfilBase(), 'CLIENTE_GESTOR', config) as { regrasProtegidas: Array<{ id: string }> };
    expect(saida.regrasProtegidas.map((r) => r.id)).toEqual(['idioma']);
  });

  it('não altera a config recebida', () => {
    const config = configBase();
    const copia = JSON.stringify(config);
    projetarConfig(perfilBase({ 'objetivo.respostas': 'oculto' }, { consultar_contato: 'oculto' }), 'CLIENTE_GESTOR', config);
    expect(JSON.stringify(config)).toBe(copia);
  });
});

describe('validarPatch: permissão', () => {
  const perfil = perfilBase({ 'objetivo.respostas': 'oculto', 'problemas.mensagem': 'leitura' });

  it('cliente gestor edita o campo liberado', () => {
    expect(validarPatch(perfil, 'CLIENTE_GESTOR', { 'identidade.nome': 'Bia' })).toEqual({ ok: true });
  });

  it('recusa campo oculto e campo só leitura, com o motivo de cada um', () => {
    const r = validarPatch(perfil, 'CLIENTE_GESTOR', { 'objetivo.respostas': {}, 'problemas.mensagem': 'y', 'identidade.nome': 'ok' });
    expect(violacoes(r)).toEqual([
      { campo: 'objetivo.respostas', motivo: 'OCULTO' },
      { campo: 'problemas.mensagem', motivo: 'SOMENTE_LEITURA' },
    ]);
  });

  it.each(['CLIENTE_LEITOR', 'SISTEMA'] as const)('%s não edita nada, nem o que o perfil libera', (papel) => {
    const r = validarPatch(perfil, papel, { 'identidade.nome': 'Bia', 'problemas.mensagem': 'y', 'objetivo.respostas': {} });
    expect(violacoes(r)).toEqual([
      { campo: 'identidade.nome', motivo: 'SOMENTE_LEITURA' },
      { campo: 'problemas.mensagem', motivo: 'SOMENTE_LEITURA' },
      { campo: 'objetivo.respostas', motivo: 'OCULTO' },
    ]);
  });

  it.each(UPP)('%s é isento de permissão', (papel) => {
    expect(validarPatch(perfil, papel, { 'objetivo.respostas': {}, 'problemas.mensagem': 'y' })).toEqual({ ok: true });
  });

  it.each([...CLIENTES, ...UPP])('%s: campo desconhecido é sempre recusado', (papel) => {
    expect(violacoes(validarPatch(perfil, papel, { 'identidade.inexistente': 'x', constructor: 1 }))).toEqual([
      { campo: 'identidade.inexistente', motivo: 'CAMPO_DESCONHECIDO' },
      { campo: 'constructor', motivo: 'CAMPO_DESCONHECIDO' },
    ]);
  });

  it('patch vazio é válido', () => {
    expect(validarPatch(perfil, 'CLIENTE_GESTOR', {})).toEqual({ ok: true });
  });

  it('campo ausente nas permissões vale oculto', () => {
    const p = perfilBase();
    delete p.permissoes['problemas.mensagem'];
    expect(violacoes(validarPatch(p, 'CLIENTE_GESTOR', { 'problemas.mensagem': 'x' }))).toEqual([{ campo: 'problemas.mensagem', motivo: 'OCULTO' }]);
  });
});

describe('validarPatch: limites e tipos', () => {
  const perfil = perfilBase();

  it('texto no limite passa e acima do limite é recusado com o limite', () => {
    expect(validarPatch(perfil, 'CLIENTE_GESTOR', { 'identidade.nome': 'x'.repeat(20) })).toEqual({ ok: true });
    expect(violacoes(validarPatch(perfil, 'CLIENTE_GESTOR', { 'identidade.nome': 'x'.repeat(21) }))).toEqual([
      { campo: 'identidade.nome', motivo: 'LIMITE_EXCEDIDO', limite: 20 },
    ]);
  });

  it('MASTER e UPP são isentos de permissão, não de limite', () => {
    for (const papel of UPP) {
      expect(violacoes(validarPatch(perfil, papel, { 'identidade.nome': 'x'.repeat(21) }))).toEqual([
        { campo: 'identidade.nome', motivo: 'LIMITE_EXCEDIDO', limite: 20 },
      ]);
    }
  });

  it('cada item de lista tem o limite do campo', () => {
    const comLimite = perfilBase({}, {}, { limites: { ...perfil.limites, 'regras.cliente': 15 } });
    expect(validarPatch(comLimite, 'CLIENTE_GESTOR', { 'regras.cliente': ['a'.repeat(15)] })).toEqual({ ok: true });
    expect(violacoes(validarPatch(comLimite, 'CLIENTE_GESTOR', { 'regras.cliente': ['ok', 'a'.repeat(16)] }))).toEqual([
      { campo: 'regras.cliente', motivo: 'LIMITE_EXCEDIDO', limite: 15 },
    ]);
  });

  it('lista sem limite configurado usa o padrão do domínio e tem teto de itens', () => {
    expect(violacoes(validarPatch(perfil, 'CLIENTE_GESTOR', { 'regras.cliente': ['a'.repeat(301)] }))).toEqual([
      { campo: 'regras.cliente', motivo: 'LIMITE_EXCEDIDO', limite: 300 },
    ]);
    expect(violacoes(validarPatch(perfil, 'CLIENTE_GESTOR', { 'regras.cliente': Array(51).fill('a') }))[0]?.motivo).toBe('TIPO_INVALIDO');
  });

  it('Respostas padrão: temas a evitar e sempre mencionar têm até 50 itens e 300 caracteres por item, ou o limite do perfil', () => {
    for (const campo of ['regras.temasEvitar', 'regras.informacoesMencionar']) {
      expect(validarPatch(perfil, 'CLIENTE_GESTOR', { [campo]: ['a'.repeat(300)] })).toEqual({ ok: true });
      expect(validarPatch(perfil, 'CLIENTE_GESTOR', { [campo]: Array(50).fill('a') })).toEqual({ ok: true });
      expect(violacoes(validarPatch(perfil, 'CLIENTE_GESTOR', { [campo]: ['a'.repeat(301)] }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 300 }]);
      expect(violacoes(validarPatch(perfil, 'CLIENTE_GESTOR', { [campo]: Array(51).fill('a') }))[0]?.motivo).toBe('TIPO_INVALIDO');
      const comLimite = perfilBase({}, {}, { limites: { ...perfil.limites, [campo]: 20 } });
      expect(violacoes(validarPatch(comLimite, 'CLIENTE_GESTOR', { [campo]: ['a'.repeat(21)] }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 20 }]);
    }
  });

  it('Respostas padrão: campo oculto ou somente leitura no perfil não deixa o cliente gravar', () => {
    for (const campo of ['regras.temasEvitar', 'regras.informacoesMencionar']) {
      const oculto = perfilBase({ [campo]: 'oculto' });
      const leitura = perfilBase({ [campo]: 'leitura' });
      expect(violacoes(validarPatch(oculto, 'CLIENTE_GESTOR', { [campo]: ['x'] }))[0]?.motivo).toBeDefined();
      expect(violacoes(validarPatch(leitura, 'CLIENTE_GESTOR', { [campo]: ['x'] }))[0]?.motivo).toBeDefined();
      expect(validarPatch(oculto, 'UPP', { [campo]: ['x'] })).toEqual({ ok: true });
    }
  });

  it('texto sem limite configurado usa o padrão do domínio', () => {
    const p = perfilBase();
    delete p.limites['problemas.mensagem'];
    expect(violacoes(validarPatch(p, 'CLIENTE_GESTOR', { 'problemas.mensagem': 'a'.repeat(2001) }))).toEqual([
      { campo: 'problemas.mensagem', motivo: 'LIMITE_EXCEDIDO', limite: 2000 },
    ]);
  });

  it('ia.instrucoes limita o texto', () => {
    expect(validarPatch(perfil, 'UPP', { 'ia.instrucoes': { ativas: true, texto: 'x'.repeat(90) } })).toEqual({ ok: true });
    expect(violacoes(validarPatch(perfil, 'UPP', { 'ia.instrucoes': { ativas: true, texto: 'x'.repeat(91) } }))).toEqual([
      { campo: 'ia.instrucoes', motivo: 'LIMITE_EXCEDIDO', limite: 90 },
    ]);
  });

  it.each<[string, unknown]>([
    ['identidade.nome', 10],
    ['regras.cliente', 'texto'],
    ['regras.cliente', [1]],
    ['tom.preset', 'informal'],
    ['tom.preset', null],
    ['ia.esforco', 'extreme'],
    ['ia.tetoTokens', 'x'],
    ['ia.tetoTokens', { ativo: true, valor: 0 }],
    ['ia.tetoTokens', { ativo: true, valor: 1.5 }],
    ['ia.tetoTokens', { ativo: 'sim', valor: 10 }],
    ['ia.envio', { modo: 'agora', atrasoSegundos: 0 }],
    ['ia.envio', { modo: 'atraso', atrasoSegundos: -1 }],
    ['ia.envio', { modo: 'atraso', atrasoSegundos: 31 }],
    ['ia.envio', { modo: 'atraso', atrasoSegundos: 3600 }],
    ['ia.instrucoes', 'texto'],
    ['habilidades.ativas', 'consultar_base'],
    ['conhecimento.bases', 'x'],
    ['formatacao.modelo', ''],
    ['formatacao.modelo', 5],
    ['formatacao.instrucoes', 'texto'],
    ['formatacao.limiteTokens', 'x'],
    ['formatacao.limiteTokens', { ativo: true, valor: 199 }],
    ['formatacao.limiteTokens', { ativo: true, valor: 4001 }],
    ['formatacao.limiteTokens', { ativo: true, valor: 800.5 }],
    ['formatacao.limiteTokens', { ativo: 'sim', valor: 800 }],
  ])('tipo inválido em %s', (campo, valor) => {
    expect(violacoes(validarPatch(perfil, papelQueEdita(campo), { [campo]: valor }))[0]).toMatchObject({ campo, motivo: 'TIPO_INVALIDO' });
  });

  it('as folhas antigas respostas.* viraram campo desconhecido', () => {
    for (const campo of ['respostas.temasEvitar', 'respostas.informacoesMencionar']) {
      expect(violacoes(validarPatch(perfil, 'CLIENTE_GESTOR', { [campo]: ['x'] }))).toEqual([{ campo, motivo: 'CAMPO_DESCONHECIDO' }]);
    }
  });

  it('instruções de formatação: limite do perfil (90 no fixture) e teto fixo de 4000 mesmo se o perfil permitir mais', () => {
    expect(validarPatch(perfil, 'UPP', { 'formatacao.instrucoes': { ativas: true, texto: 'x'.repeat(90) } })).toEqual({ ok: true });
    expect(violacoes(validarPatch(perfil, 'UPP', { 'formatacao.instrucoes': { ativas: true, texto: 'x'.repeat(91) } }))).toEqual([
      { campo: 'formatacao.instrucoes', motivo: 'LIMITE_EXCEDIDO', limite: 90 },
    ]);
    const generoso = perfilBase({}, {}, { limites: { 'formatacao.instrucoes': 20000 } });
    expect(violacoes(validarPatch(generoso, 'UPP', { 'formatacao.instrucoes': { ativas: true, texto: 'x'.repeat(4001) } }))).toEqual([
      { campo: 'formatacao.instrucoes', motivo: 'LIMITE_EXCEDIDO', limite: 4000 },
    ]);
  });

  it.each<[string, unknown]>([
    ['tom.preset', 'tecnico'],
    ['ia.esforco', null],
    ['ia.esforco', 'high'],
    ['ia.provedorId', null],
    ['ia.tetoTokens', { ativo: false, valor: 4000 }],
    ['formatacao.modelo', null],
    ['formatacao.modelo', 'gpt-5-mini'],
    ['formatacao.instrucoes', { ativas: false, texto: '' }],
    ['formatacao.limiteTokens', { ativo: true, valor: 200 }],
    ['formatacao.limiteTokens', { ativo: true, valor: 4000 }],
    ['formatacao.limiteTokens', { ativo: false, valor: 800 }],
    ['ia.envio', { modo: 'atraso', atrasoSegundos: 30 }],
    ['conhecimento.bases', [{ baseId: 'b' }]],
  ])('valor válido em %s', (campo, valor) => {
    expect(validarPatch(perfil, papelQueEdita(campo), { [campo]: valor })).toEqual({ ok: true });
  });

  it('coleta todas as violações de uma vez', () => {
    const r = validarPatch(perfilBase({ 'objetivo.respostas': 'oculto' }), 'CLIENTE_GESTOR', {
      'objetivo.respostas': {}, 'identidade.nome': 'x'.repeat(30), 'tom.preset': 'x', nada: 1,
    });
    expect(violacoes(r).map((v) => v.motivo)).toEqual(['OCULTO', 'LIMITE_EXCEDIDO', 'TIPO_INVALIDO', 'CAMPO_DESCONHECIDO']);
  });
});

describe('validarPatch: habilidades', () => {
  const perfil = perfilBase({}, {
    consultar_base: 'edicao', consultar_contato: 'oculto', transferir_para_equipe: 'leitura', concluir_atendimento: 'edicao',
  });
  const atual = configBase(); // ativas: consultar_base, consultar_contato (oculta), transferir_para_equipe (leitura)

  it('o cliente envia o que vê: a habilidade oculta ativa não conta como removida', () => {
    expect(validarPatch(perfil, 'CLIENTE_GESTOR', { 'habilidades.ativas': ['consultar_base', 'transferir_para_equipe'] }, atual)).toEqual({ ok: true });
  });

  it('adicionar habilidade liberada para edição passa', () => {
    const r = validarPatch(perfil, 'CLIENTE_GESTOR', { 'habilidades.ativas': ['consultar_base', 'transferir_para_equipe', 'concluir_atendimento'] }, atual);
    expect(r).toEqual({ ok: true });
  });

  it('remover habilidade liberada para edição passa', () => {
    expect(validarPatch(perfil, 'CLIENTE_GESTOR', { 'habilidades.ativas': ['transferir_para_equipe'] }, atual)).toEqual({ ok: true });
  });

  it('remover habilidade em leitura é recusado', () => {
    const r = validarPatch(perfil, 'CLIENTE_GESTOR', { 'habilidades.ativas': ['consultar_base'] }, atual);
    expect(violacoes(r)).toEqual([{ campo: 'habilidades.ativas', motivo: 'SOMENTE_LEITURA', habilidade: 'transferir_para_equipe' }]);
  });

  it('adicionar habilidade em leitura é recusado', () => {
    const sem = { ...atual, habilidades: { ativas: ['consultar_base'] } };
    const r = validarPatch(perfil, 'CLIENTE_GESTOR', { 'habilidades.ativas': ['consultar_base', 'transferir_para_equipe'] }, sem);
    expect(violacoes(r)).toEqual([{ campo: 'habilidades.ativas', motivo: 'SOMENTE_LEITURA', habilidade: 'transferir_para_equipe' }]);
  });

  it('manter a habilidade em leitura que já estava ativa passa', () => {
    expect(validarPatch(perfil, 'CLIENTE_GESTOR', { 'habilidades.ativas': ['transferir_para_equipe'] }, { ...atual, habilidades: { ativas: ['transferir_para_equipe'] } })).toEqual({ ok: true });
  });

  it('citar habilidade oculta ou desconhecida no patch falha com OCULTO', () => {
    const r = validarPatch(perfil, 'CLIENTE_GESTOR', { 'habilidades.ativas': ['consultar_base', 'consultar_contato', 'acionar_api', 'transferir_para_equipe'] }, atual);
    expect(violacoes(r)).toEqual([
      { campo: 'habilidades.ativas', motivo: 'OCULTO', habilidade: 'consultar_contato' },
      { campo: 'habilidades.ativas', motivo: 'OCULTO', habilidade: 'acionar_api' },
    ]);
  });

  it('habilidades.ativas em leitura recusa o campo inteiro', () => {
    const p = perfilBase({ 'habilidades.ativas': 'leitura' });
    expect(violacoes(validarPatch(p, 'CLIENTE_GESTOR', { 'habilidades.ativas': [] }, atual))).toEqual([{ campo: 'habilidades.ativas', motivo: 'SOMENTE_LEITURA' }]);
  });

  it('sem a config atual, toda habilidade pedida conta como adicionada', () => {
    const r = validarPatch(perfil, 'CLIENTE_GESTOR', { 'habilidades.ativas': ['consultar_base', 'transferir_para_equipe'] });
    expect(violacoes(r)).toEqual([{ campo: 'habilidades.ativas', motivo: 'SOMENTE_LEITURA', habilidade: 'transferir_para_equipe' }]);
  });

  it.each(UPP)('%s troca qualquer lista de habilidades', (papel) => {
    expect(validarPatch(perfil, papel, { 'habilidades.ativas': ['consultar_contato'] }, atual)).toEqual({ ok: true });
  });
});

describe('aplicarPatch', () => {
  const perfil = perfilBase({}, { consultar_contato: 'oculto' });

  it('o cliente mantém as habilidades ocultas que já estavam ativas', () => {
    const saida = aplicarPatch(perfil, 'CLIENTE_GESTOR', configBase(), { 'habilidades.ativas': ['transferir_para_equipe', 'concluir_atendimento'] }) as { habilidades: { ativas: string[] } };
    expect(saida.habilidades.ativas).toEqual(['consultar_contato', 'transferir_para_equipe', 'concluir_atendimento']);
  });

  it('UPP substitui a lista', () => {
    const saida = aplicarPatch(perfil, 'UPP', configBase(), { 'habilidades.ativas': ['consultar_base'] }) as { habilidades: { ativas: string[] } };
    expect(saida.habilidades.ativas).toEqual(['consultar_base']);
  });

  it('grava campos em seção existente ou nova, sem mexer na config recebida', () => {
    const atual = configBase();
    const copia = JSON.stringify(atual);
    const saida = aplicarPatch(perfil, 'CLIENTE_GESTOR', atual, { 'identidade.nome': 'Bia', 'conhecimento.bases': [1] }) as Record<string, Record<string, unknown>>;
    expect(saida.identidade?.nome).toBe('Bia');
    expect(saida.identidade?.assinar).toBe(false);
    expect(saida.conhecimento?.bases).toEqual([1]);
    expect(JSON.stringify(atual)).toBe(copia);
  });
});

describe('objetivo ("Quem é o agente", DEV-364)', () => {
  it('projetarParaPapel leva a lista de objetivos e os obrigatórios; com objetivo.id oculto, a lista vai vazia', () => {
    const objetivos = [{ id: 'qualificar', titulo: 'Qualificar', descricao: 'Entender o interesse.', perguntas: [{ id: 'quem-atende', texto: 'Quem atende?', tipo: 'texto' as const }], exemplos: [] }];
    const visivel = projetarParaPapel(perfilBase({}, {}, { objetivos, obrigatorios: ['objetivo.id'] }), 'CLIENTE_GESTOR');
    expect(visivel.objetivos).toEqual(objetivos);
    expect(visivel.obrigatorios).toEqual(['objetivo.id']);
    expect(projetarParaPapel(perfilBase({ 'objetivo.id': 'oculto' }, {}, { objetivos }), 'CLIENTE_GESTOR').objetivos).toEqual([]);
    expect(projetarParaPapel(perfilBase({ 'objetivo.id': 'oculto' }, {}, { objetivos }), 'UPP').objetivos).toEqual(objetivos);
  });

  const gestor = (p = perfilBase(), patch: Record<string, unknown>) => validarPatch(p, 'CLIENTE_GESTOR', patch);

  it('objetivo.id: identificador de até 40 ou nulo', () => {
    expect(gestor(perfilBase(), { 'objetivo.id': 'qualificar' })).toEqual({ ok: true });
    expect(gestor(perfilBase(), { 'objetivo.id': null })).toEqual({ ok: true });
    expect(violacoes(gestor(perfilBase(), { 'objetivo.id': 7 }))).toEqual([{ campo: 'objetivo.id', motivo: 'TIPO_INVALIDO' }]);
    expect(violacoes(gestor(perfilBase(), { 'objetivo.id': 'a'.repeat(41) }))).toEqual([{ campo: 'objetivo.id', motivo: 'LIMITE_EXCEDIDO', limite: 40 }]);
  });

  it('comportamento.descricao saiu: patch com ele é campo desconhecido', () => {
    expect(violacoes(gestor(perfilBase(), { 'comportamento.descricao': 'x' }))).toEqual([{ campo: 'comportamento.descricao', motivo: 'CAMPO_DESCONHECIDO' }]);
  });
});

describe('assinar e campos removidos', () => {
  const gestor = (p: ReturnType<typeof perfilBase>, patch: Record<string, unknown>) => validarPatch(p, 'CLIENTE_GESTOR', patch);

  it('identidade.apelido foi removida: patch com ela é tratado como campo desconhecido e nada é gravado', () => {
    expect(violacoes(gestor(perfilBase(), { 'identidade.apelido': 'Bea' }))).toEqual([{ campo: 'identidade.apelido', motivo: 'CAMPO_DESCONHECIDO' }]);
    expect(violacoes(validarPatch(perfilBase(), 'UPP', { 'identidade.apelido': 'Bea' }))).toEqual([{ campo: 'identidade.apelido', motivo: 'CAMPO_DESCONHECIDO' }]);
    expect(JSON.stringify(aplicarPatch(perfilBase(), 'CLIENTE_GESTOR', configBase(), { 'identidade.apelido': 'Bea' }))).not.toContain('apelido');
  });

  it('assinar só aceita booleano', () => {
    expect(gestor(perfilBase(), { 'identidade.assinar': true })).toEqual({ ok: true });
    expect(violacoes(gestor(perfilBase(), { 'identidade.assinar': 'sim' }))).toEqual([{ campo: 'identidade.assinar', motivo: 'TIPO_INVALIDO' }]);
  });

  it('tom.exemplo, tom.formato e tom.notas saíram (TOM-2): campo desconhecido para o cliente e para a Upp, e nada é gravado', () => {
    for (const [campo, valor] of [['tom.exemplo', 'Claro!'], ['tom.formato', 'curta'], ['tom.notas', 'Sem gírias.']] as const) {
      expect(violacoes(gestor(perfilBase(), { [campo]: valor }))).toEqual([{ campo, motivo: 'CAMPO_DESCONHECIDO' }]);
      expect(violacoes(validarPatch(perfilBase(), 'UPP', { [campo]: valor }))).toEqual([{ campo, motivo: 'CAMPO_DESCONHECIDO' }]);
      const tom = (aplicarPatch(perfilBase(), 'CLIENTE_GESTOR', configBase(), { [campo]: valor }) as { tom: Record<string, unknown> }).tom;
      expect(tom).toEqual({ preset: 'proximo' });
    }
  });

  it('seguem a permissão por perfil: oculto some para o cliente, leitura não grava, a Upp edita', () => {
    for (const campo of ['identidade.assinar']) {
      const valor = true;
      expect(violacoes(gestor(perfilBase({ [campo]: 'oculto' }), { [campo]: valor }))).toEqual([{ campo, motivo: 'OCULTO' }]);
      expect(violacoes(gestor(perfilBase({ [campo]: 'leitura' }), { [campo]: valor }))).toEqual([{ campo, motivo: 'SOMENTE_LEITURA' }]);
      expect(validarPatch(perfilBase({ [campo]: 'oculto' }), 'UPP', { [campo]: valor })).toEqual({ ok: true });
      const projetada = projetarConfig(perfilBase({ [campo]: 'oculto' }), 'CLIENTE_GESTOR', configBase()) as Record<string, Record<string, unknown>>;
      expect(projetada[campo.split('.')[0]!]).not.toHaveProperty(campo.split('.')[1]!);
    }
  });
});

describe('regras.conduta e ia.temperatura', () => {
  const perfil = () => perfilBase();
  const ok = (patch: Record<string, unknown>) => validarPatch(perfil(), 'CLIENTE_GESTOR', patch).ok;

  it('conduta aceita ids do catálogo sem repetição; recusa desconhecido, repetido e tipo errado', () => {
    expect(ok({ 'regras.conduta': ['direta', 'foco'] })).toBe(true);
    expect(ok({ 'regras.conduta': [] })).toBe(true);
    expect(ok({ 'regras.conduta': ['inexistente'] })).toBe(false);
    expect(ok({ 'regras.conduta': ['foco', 'foco'] })).toBe(false);
    expect(ok({ 'regras.conduta': 'foco' })).toBe(false);
    expect(ok({ 'regras.conduta': [1] })).toBe(false);
  });

  it('conduta é gravada na ordem do catálogo', () => {
    const nova = aplicarPatch(perfil(), 'CLIENTE_GESTOR', {}, { 'regras.conduta': ['papel', 'direta'] }) as { regras: { conduta: string[] } };
    expect(nova.regras.conduta).toEqual(['direta', 'papel']);
  });

  it('temperatura: 0..1 com uma casa ou null; fora disso é recusada', () => {
    // Só a Upp mexe na temperatura: o formato é o mesmo, vale para o papel dela.
    const ok = (patch: Record<string, unknown>) => validarPatch(perfil(), 'UPP', patch).ok;
    for (const v of [0, 0.1, 0.7, 1, null]) expect(ok({ 'ia.temperatura': v }), String(v)).toBe(true);
    for (const v of [-0.1, 1.1, 2, 0.55, 0.123, '0.5', NaN, Infinity, true]) expect(ok({ 'ia.temperatura': v }), String(v)).toBe(false);
  });
});

describe('objetivo.respostas (respostas às perguntas do objetivo, Frente P)', () => {
  const campo = 'objetivo.respostas';
  const objetivos = [
    {
      id: 'a',
      titulo: 'A',
      descricao: '',
      exemplos: [],
      perguntas: [
        { id: 'foco', texto: 'Quem atender primeiro?', tipo: 'texto' as const },
        { id: 'curta', texto: 'Cidade?', tipo: 'texto' as const, limite: 10 },
        { id: 'passa-preco', texto: 'Pode passar preço?', tipo: 'sim_nao' as const, instrucaoSim: 'Só preço da base.', instrucaoNao: 'Não passe preço.' },
        { id: 'canal', texto: 'Canal?', tipo: 'escolha' as const, opcoes: [{ id: 'op-1', texto: 'WhatsApp' }, { id: 'op-2', texto: 'E-mail' }] },
      ],
    },
    { id: 'b', titulo: 'B', descricao: '', exemplos: [], perguntas: [{ id: 'passa-preco', texto: 'Pode passar preço?', tipo: 'sim_nao' as const }, { id: 'so-b', texto: 'Só do B?', tipo: 'texto' as const }] },
  ];
  const perfil = () => perfilBase({}, {}, { objetivos });
  const comA = { objetivo: { id: 'a', respostas: {} } };
  const g = (respostas: unknown, p = perfil(), atual: Record<string, unknown> = comA) => validarPatch(p, 'CLIENTE_GESTOR', { [campo]: respostas }, atual);

  it('aceita texto, sim ou não e uma das opções; resposta vazia ou nula apaga e vale', () => {
    expect(g({ foco: 'Quem pede orçamento.', 'passa-preco': true, canal: 'E-mail' })).toEqual({ ok: true });
    expect(g({ 'passa-preco': false })).toEqual({ ok: true });
    expect(g({ foco: '', 'passa-preco': null, canal: '' })).toEqual({ ok: true });
    expect(g({})).toEqual({ ok: true });
  });

  it('texto curto: limite padrão de 300 depois do trim, ou o limite que a Upp definiu; emoji conta como 1', () => {
    expect(g({ foco: `  ${'a'.repeat(300)}  ` })).toEqual({ ok: true });
    expect(violacoes(g({ foco: 'a'.repeat(301) }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 300, pergunta: 'foco' }]);
    expect(g({ curta: 'a'.repeat(10) })).toEqual({ ok: true });
    expect(violacoes(g({ curta: 'a'.repeat(11) }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 10, pergunta: 'curta' }]);
    expect(g({ foco: '😀'.repeat(300) })).toEqual({ ok: true });
    expect(violacoes(g({ foco: '😀'.repeat(301) }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 300, pergunta: 'foco' }]);
    // O limite do perfil para outros campos não muda este.
    expect(violacoes(g({ foco: 'a'.repeat(301) }, perfilBase({}, {}, { objetivos, limites: { ...perfilBase().limites, [campo]: 5000 } })))).toHaveLength(1);
  });

  it('tipo errado por pergunta: texto com número, sim ou não com texto, escolha com sim ou não', () => {
    expect(violacoes(g({ foco: 7 }))).toEqual([{ campo, motivo: 'TIPO_INVALIDO', pergunta: 'foco' }]);
    expect(violacoes(g({ 'passa-preco': 'sim' }))).toEqual([{ campo, motivo: 'TIPO_INVALIDO', pergunta: 'passa-preco' }]);
    expect(violacoes(g({ canal: true }))).toEqual([{ campo, motivo: 'TIPO_INVALIDO', pergunta: 'canal' }]);
    expect(violacoes(g({ foco: false }))).toEqual([{ campo, motivo: 'TIPO_INVALIDO', pergunta: 'foco' }]);
  });

  it('escolha fora da lista de opções da Upp é recusada', () => {
    expect(violacoes(g({ canal: 'Telefone' }))).toEqual([{ campo, motivo: 'OPCAO_INVALIDA', pergunta: 'canal' }]);
    expect(violacoes(g({ canal: 'whatsapp' }))).toEqual([{ campo, motivo: 'OPCAO_INVALIDA', pergunta: 'canal' }]);
    expect(g({ canal: ' WhatsApp ' })).toEqual({ ok: true });
  });

  it('pergunta que não existe no objetivo, ou sem objetivo escolhido, é recusada; o objetivo do próprio patch é o que vale', () => {
    expect(violacoes(g({ 'so-b': 'x' }))).toEqual([{ campo, motivo: 'CAMPO_DESCONHECIDO', pergunta: 'so-b' }]);
    expect(violacoes(g({ foco: 'x' }, perfil(), { objetivo: { id: null, respostas: {} } }))).toEqual([{ campo, motivo: 'CAMPO_DESCONHECIDO', pergunta: 'foco' }]);
    expect(violacoes(g({ foco: 'x' }, perfil(), {}))).toHaveLength(1);
    expect(validarPatch(perfil(), 'CLIENTE_GESTOR', { 'objetivo.id': 'b', [campo]: { 'so-b': 'x' } }, comA)).toEqual({ ok: true });
    expect(violacoes(validarPatch(perfil(), 'CLIENTE_GESTOR', { 'objetivo.id': 'b', [campo]: { foco: 'x' } }, comA))).toEqual([{ campo, motivo: 'CAMPO_DESCONHECIDO', pergunta: 'foco' }]);
  });

  it('formato inválido: lista, texto, número e objeto aninhado', () => {
    for (const v of [[], 'texto', 5, null, { foco: { a: 1 } }, { foco: ['x'] }]) expect(violacoes(g(v)), JSON.stringify(v)).toEqual([expect.objectContaining({ campo, motivo: 'TIPO_INVALIDO' })]);
  });

  it('oculto: cliente recusado e a projeção esconde; leitura: vê mas não grava; a Upp edita', () => {
    const o = perfilBase({ [campo]: 'oculto' }, {}, { objetivos });
    expect(violacoes(validarPatch(o, 'CLIENTE_GESTOR', { [campo]: {} }, comA))).toEqual([{ campo, motivo: 'OCULTO' }]);
    expect(validarPatch(o, 'UPP', { [campo]: { foco: 'x' } }, comA)).toEqual({ ok: true });
    const config = { objetivo: { id: 'a', respostas: { foco: 'x' } } };
    expect(projetarConfig(o, 'CLIENTE_GESTOR', config)).toEqual({ objetivo: { id: 'a' } });
    const l = perfilBase({ [campo]: 'leitura' }, {}, { objetivos });
    expect(violacoes(validarPatch(l, 'CLIENTE_GESTOR', { [campo]: {} }, comA))).toEqual([{ campo, motivo: 'SOMENTE_LEITURA' }]);
    expect(projetarConfig(l, 'CLIENTE_GESTOR', config)).toEqual(config);
  });

  it('grava sem os espaços das pontas e sem as respostas vazias', () => {
    const r = aplicarPatch(perfil(), 'CLIENTE_GESTOR', { ...configBase(), ...comA }, { [campo]: { foco: '  a\n\nb \n', curta: '   ', 'passa-preco': false, canal: null } });
    expect(r.objetivo).toEqual({ id: 'a', respostas: { foco: 'a\n\nb', 'passa-preco': false } });
  });

  it('trocar de objetivo leva só as respostas das perguntas que o novo objetivo também tem (mesmo id)', () => {
    const atual = { ...configBase(), objetivo: { id: 'a', respostas: { foco: 'x', 'passa-preco': true } } };
    const r = aplicarPatch(perfil(), 'CLIENTE_GESTOR', atual, { 'objetivo.id': 'b' });
    expect(r.objetivo).toEqual({ id: 'b', respostas: { 'passa-preco': true } });
    // Patch dos dois ao mesmo tempo: vale o que o patch manda, dentro do objetivo novo.
    const dois = aplicarPatch(perfil(), 'CLIENTE_GESTOR', atual, { 'objetivo.id': 'b', [campo]: { 'so-b': 'y', foco: 'z' } });
    expect(dois.objetivo).toEqual({ id: 'b', respostas: { 'so-b': 'y' } });
    // Sem objetivo (nulo): nenhuma resposta fica.
    expect(aplicarPatch(perfil(), 'CLIENTE_GESTOR', atual, { 'objetivo.id': null }).objetivo).toEqual({ id: null, respostas: {} });
  });

  it('o cliente não recebe as orientações do sim e do não (são da Upp); a Upp recebe', () => {
    const cliente = projetarParaPapel(perfil(), 'CLIENTE_GESTOR').objetivos[0]!.perguntas.find((p) => p.id === 'passa-preco')!;
    expect(cliente).toEqual({ id: 'passa-preco', texto: 'Pode passar preço?', tipo: 'sim_nao' });
    const upp = projetarParaPapel(perfil(), 'UPP').objetivos[0]!.perguntas.find((p) => p.id === 'passa-preco')!;
    expect(upp).toMatchObject({ instrucaoSim: 'Só preço da base.', instrucaoNao: 'Não passe preço.' });
  });
});
describe('habilidades.acoes (config das ações, sem folha própria)', () => {
  const dest = (id: string) => ({ destinos: [{ chave: 'comercial', id, nome: 'Comercial' }] });
  const entrada = { transferir_para_equipe: dest('eq-1') };
  // SAU-1: a conclusão não tem mais configuração (a pesquisa de satisfação saiu da v2); o exemplo por entrada usa atualizar_contato.
  const contato = { permitirNome: true };
  const atual = { habilidades: { ativas: ['consultar_base'], acoes: { transferir_para_equipe: dest('eq-0'), atualizar_contato: contato } } };

  it('não é folha do catálogo (nada de permissão nem migração de perfis) mas o patch a aceita', () => {
    expect((CAMPOS_PERMISSAO as readonly string[]).includes('habilidades.acoes')).toBe(false);
    expect(validarPatch(perfilBase(), 'CLIENTE_GESTOR', { 'habilidades.acoes': entrada }).ok).toBe(true);
    expect(violacoes(validarPatch(perfilBase(), 'UPP', { 'habilidades.acao': entrada }))).toEqual([{ campo: 'habilidades.acao', motivo: 'CAMPO_DESCONHECIDO' }]);
  });

  it('segue o nível de habilidades.ativas: oculto e leitura barram o cliente; a Upp sempre edita', () => {
    expect(violacoes(validarPatch(perfilBase({ 'habilidades.ativas': 'oculto' }), 'CLIENTE_GESTOR', { 'habilidades.acoes': entrada }))).toEqual([{ campo: 'habilidades.acoes', motivo: 'OCULTO' }]);
    expect(violacoes(validarPatch(perfilBase({ 'habilidades.ativas': 'leitura' }), 'CLIENTE_GESTOR', { 'habilidades.acoes': entrada }))).toEqual([{ campo: 'habilidades.acoes', motivo: 'SOMENTE_LEITURA' }]);
    expect(violacoes(validarPatch(perfilBase({ 'habilidades.ativas': 'leitura' }), 'CLIENTE_LEITOR', { 'habilidades.acoes': entrada }))).toHaveLength(1);
    expect(validarPatch(perfilBase({ 'habilidades.ativas': 'oculto' }), 'UPP', { 'habilidades.acoes': entrada }).ok).toBe(true);
  });

  it('por entrada: o cliente só muda a habilidade que edita; a de leitura ou oculta fica como está', () => {
    const p = perfilBase({}, { transferir_para_equipe: 'edicao', atualizar_contato: 'leitura' });
    const igual = { ...entrada, atualizar_contato: contato };
    expect(validarPatch(p, 'CLIENTE_GESTOR', { 'habilidades.acoes': igual }, atual).ok).toBe(true);
    expect(violacoes(validarPatch(p, 'CLIENTE_GESTOR', { 'habilidades.acoes': { ...igual, atualizar_contato: { permitirNome: false } } }, atual))).toEqual([
      { campo: 'habilidades.acoes', motivo: 'SOMENTE_LEITURA', habilidade: 'atualizar_contato' },
    ]);
    const oculta = perfilBase({}, { atualizar_contato: 'oculto' });
    expect(violacoes(validarPatch(oculta, 'CLIENTE_GESTOR', { 'habilidades.acoes': { atualizar_contato: { permitirNome: false } } }, atual))).toEqual([
      { campo: 'habilidades.acoes', motivo: 'OCULTO', habilidade: 'atualizar_contato' },
    ]);
  });

  it('formato genérico: objeto, chave de habilidade, valor objeto e tamanho máximo', () => {
    const ruim = (v: unknown) => violacoes(validarPatch(perfilBase(), 'UPP', { 'habilidades.acoes': v })).map((x) => x.motivo);
    expect(ruim([])).toEqual(['TIPO_INVALIDO']);
    expect(ruim(null)).toEqual(['TIPO_INVALIDO']);
    expect(ruim({ 'Chave Ruim': {} })).toEqual(['TIPO_INVALIDO']);
    expect(ruim({ transferir_para_equipe: 'texto' })).toEqual(['TIPO_INVALIDO']);
    expect(ruim({ transferir_para_equipe: { texto: 'x'.repeat(40_001) } })).toEqual(['LIMITE_EXCEDIDO']);
    // Habilidade conhecida com formato fora do esquema (chave de destino repetida, campo desconhecido): recusada na gravação.
    expect(ruim({ transferir_para_equipe: { destinos: [dest('a').destinos[0], dest('b').destinos[0]] } })).toEqual(['TIPO_INVALIDO']);
    // SAU-1: o campo csat deixou de existir: quem o enviar é recusado, com qualquer valor.
    expect(ruim({ concluir_atendimento: { csat: 'NEVER' } })).toEqual(['TIPO_INVALIDO']);
    expect(ruim({ concluir_atendimento: { csat: 'TALVEZ' } })).toEqual(['TIPO_INVALIDO']);
    expect(ruim({ atualizar_contato: { permitirNome: 'sim' } })).toEqual(['TIPO_INVALIDO']);
    expect(ruim(Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`acao_${i}`, {}])))).toEqual(['TIPO_INVALIDO']);
  });

  it('aplicarPatch grava, o cliente mantém a entrada oculta e o resultado vazio remove a chave', () => {
    const p = perfilBase({}, { atualizar_contato: 'oculto' });
    const gravado = aplicarPatch(p, 'CLIENTE_GESTOR', atual, { 'habilidades.acoes': entrada });
    expect((gravado.habilidades as { acoes: unknown }).acoes).toEqual({ ...entrada, atualizar_contato: contato });
    const vazio = aplicarPatch(perfilBase(), 'UPP', atual, { 'habilidades.acoes': {} });
    expect(vazio.habilidades).toEqual({ ativas: ['consultar_base'] });
    expect(atual.habilidades.acoes.transferir_para_equipe).toEqual(dest('eq-0')); // não altera o original
  });

  it('projetarConfig: o cliente só vê as entradas das habilidades visíveis, e nada com habilidades.ativas oculto', () => {
    const config = { ...configBase(), habilidades: { ativas: ['consultar_base'], acoes: atual.habilidades.acoes } };
    const parcial = projetarConfig(perfilBase({}, { atualizar_contato: 'oculto' }), 'CLIENTE_GESTOR', config);
    expect((parcial.habilidades as { acoes: unknown }).acoes).toEqual({ transferir_para_equipe: dest('eq-0') });
    expect((projetarConfig(perfilBase({ 'habilidades.ativas': 'oculto' }), 'CLIENTE_GESTOR', config) as { habilidades?: unknown }).habilidades).toBeUndefined();
    expect((projetarConfig(perfilBase(), 'UPP', config).habilidades as { acoes: unknown }).acoes).toEqual(atual.habilidades.acoes);
  });
});
