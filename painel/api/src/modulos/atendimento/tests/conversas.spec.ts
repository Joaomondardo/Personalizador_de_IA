import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroProibido } from '../../../compartilhado/domain/erros';
import type { Papel } from '../../../compartilhado/domain/papeis';
import type { LinhaRastro, ResumoConversaRastro } from '../application/ports/rastros-repositorio.port';
import { ConversasUseCase } from '../application/use-cases/conversas.use-case';
import type { ConteudoRastro } from '../domain/rastro';

const tenantId = randomUUID();
const agenteId = randomUUID();

const conteudo = (nome = 'Maria'): ConteudoRastro => ({
  v: 1,
  contato: { nome },
  mensagem: { texto: 'Oi', tipo: 'texto' },
  resposta: { original: 'Olá', enviada: ['Olá'] },
  fontes: [{ tipo: 'documento', nome: 'Doc.pdf', revisao: 1 }],
  trechos: [{ fonte: 'Doc.pdf', texto: 'trecho' }],
  ferramentas: [{ nome: 'consultar_base', argumentos: {}, resultado: 'r' }],
  acoes: [{ acao: 'transferir_atendimento', sucesso: true, simulada: false, detalhe: 'Transferido para a equipe "Vendas" na Helena' }],
  formatacao: null,
});

// Cifra de mentira: "c:" + JSON; qualquer outra coisa falha ao decifrar.
const cifrar = (c: ConteudoRastro) => `c:${JSON.stringify(c)}`;
const cifra = {
  decifrar: (v: string) => {
    if (!v.startsWith('c:')) throw new Error('Unsupported state or unable to authenticate data');
    return v.slice(2);
  },
};

const linha = (mudar: Partial<LinhaRastro> = {}): LinhaRastro => ({
  id: randomUUID(), criadoEm: new Date(), canalTipo: 'simulado', conversaId: 'conv-1', versaoId: randomUUID(), versaoNumero: 3,
  requestId: 'req', categoria: 'respondido', status: 'ok', codigoFalha: null, encerramento: null, tokensEntrada: 1, tokensSaida: 2, duracaoMs: 3,
  conteudoCifrado: cifrar(conteudo()), ...mudar,
});

function montar(
  opcoes: {
    agenteExiste?: boolean;
    linhas?: LinhaRastro[];
    resumos?: ResumoConversaRastro[];
    empresaExiste?: boolean;
    telefoneNoCanal?: () => Promise<string | null>;
  } = {},
) {
  const repositorio = {
    inserir: vi.fn(),
    listarConversas: vi.fn(async () => ({ ate: '2026-12-15T12:00:00.123456Z', itens: opcoes.resumos ?? [], proximoCursor: null })),
    linhasDaConversa: vi.fn(async () => opcoes.linhas ?? [linha()]),
  };
  const agentes = { obterResumos: vi.fn(async (_c: ContextoAcesso, ids: string[]) => (opcoes.agenteExiste === false ? [] : ids.map((id) => ({ agenteId: id })))) };
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const empresas = { obterTenant: vi.fn(async () => (opcoes.empresaExiste === false ? null : { id: tenantId })) };
  const canais = { consultarTelefoneDaSessao: vi.fn(opcoes.telefoneNoCanal ?? (async () => null)) };
  const uc = new ConversasUseCase(repositorio as never, agentes as never, auditoria as never, empresas as never, cifra as never, canais as never);
  vi.spyOn((uc as unknown as { logger: { warn: () => void } }).logger, 'warn').mockImplementation(() => undefined);
  return { uc, repositorio, agentes, auditoria, empresas, canais };
}

const ctxDe = (papel: Papel) => ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'X', tenantId: papel === 'CLIENTE_GESTOR' || papel === 'CLIENTE_LEITOR' ? tenantId : randomUUID(), papel, requestId: 'r' });
const CLIENTE = { visao: 'cliente' } as const;
const UPP = { visao: 'upp', tenantId } as const;

describe('ConversasUseCase (visão do cliente)', () => {
  it('só o gestor: leitor e conta Upp recebem 403', async () => {
    const { uc } = montar();
    await expect(uc.listar(ctxDe('CLIENTE_LEITOR'), CLIENTE, agenteId, {})).rejects.toBeInstanceOf(ErroProibido);
    await expect(uc.obter(ctxDe('MASTER'), CLIENTE, agenteId, 'conv-1')).rejects.toBeInstanceOf(ErroProibido);
  });

  it('agente que não é da empresa da sessão: 404', async () => {
    const { uc, repositorio } = montar({ agenteExiste: false });
    await expect(uc.listar(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, {})).rejects.toBeInstanceOf(ErroNaoEncontrado);
    await expect(uc.obter(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, 'conv-1')).rejects.toBeInstanceOf(ErroNaoEncontrado);
    expect(repositorio.linhasDaConversa).not.toHaveBeenCalled();
  });

  it('conversa sem linhas: 404 e sem auditoria', async () => {
    const { uc, auditoria } = montar({ linhas: [] });
    await expect(uc.obter(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, 'conv-x')).rejects.toBeInstanceOf(ErroNaoEncontrado);
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('nunca traz ferramentas nem trechos; o nome da equipe nas ações aparece para o gestor (16/12/2026)', async () => {
    const { uc } = montar();
    const r = await uc.obter(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, 'conv-1');
    const item = r.itens[0]!;
    expect('ferramentas' in item).toBe(false);
    expect('trechos' in item).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/consultar_base|trecho"/);
    expect(item.acoes![0]!.detalhe).toBe('Transferido para a equipe "Vendas" no Uppchannel');
    expect(item.fontes).toEqual([{ tipo: 'documento', nome: 'Doc.pdf', revisao: 1 }]);
    expect(item).toMatchObject({ versao: { numero: 3 }, consumo: { tokensEntrada: 1, tokensSaida: 2, duracaoMs: 3 }, indisponivel: false });
    expect(r.contatoNome).toBe('Maria');
  });

  it('linha que não decifra vem indisponível, sem derrubar a resposta', async () => {
    const { uc } = montar({ linhas: [linha({ conteudoCifrado: cifrar(conteudo('Ana')) }), linha({ conteudoCifrado: 'v1:quebrado' })] });
    const r = await uc.obter(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, 'conv-1');
    expect(r.itens[0]!.indisponivel).toBe(false);
    expect(r.itens[1]).toMatchObject({ indisponivel: true, mensagem: null, resposta: null, fontes: null, acoes: null });
    expect(r.contatoNome).toBe('Ana');
  });

  it('conteúdo v1 com forma inválida (acoes ausente) vira indisponível, não 500; o erro de uma linha não derruba a conversa', async () => {
    const { acoes: _a, ...semAcoes } = conteudo('Quebrada');
    const { uc } = montar({ linhas: [linha(), linha({ conteudoCifrado: `c:${JSON.stringify(semAcoes)}` })] });
    const r = await uc.obter(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, 'conv-1');
    expect(r.itens[0]!.indisponivel).toBe(false);
    expect(r.itens[1]).toMatchObject({ indisponivel: true, acoes: null, mensagem: null });
    expect(r.contatoNome).toBe('Maria');
    // Na lista também: nome nulo em vez de TypeError.
    const base = { canalTipo: 'simulado', primeiraEm: new Date(), ultimaEm: new Date(), mensagens: 1, falhas: 0, ultimaId: randomUUID(), ultimaCategoria: 'respondido', ultimaVersao: 1 };
    const lista = montar({ resumos: [{ ...base, conversaId: 'a', ultimoConteudoCifrado: `c:${JSON.stringify({ v: 1 })}` }] });
    expect((await lista.uc.listar(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, {})).itens[0]!.contatoNome).toBeNull();
  });

  it('auditoria: canal único vai em canalTipo; conversa juntada de dois canais registra a lista e canalTipo nulo', async () => {
    const um = montar();
    await um.uc.obter(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, 'conv-1');
    const ev1 = (um.auditoria.registrar.mock.calls[0] as unknown as [unknown, { mudancas: Record<string, unknown> }])[1];
    expect(ev1.mudancas.canalTipo).toBe('simulado');
    expect('canais' in ev1.mudancas).toBe(false);

    const dois = montar({ linhas: [linha({ canalTipo: 'simulado' }), linha({ canalTipo: 'helena' }), linha({ canalTipo: 'simulado' })] });
    const r = await dois.uc.obter(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, 'conv-1');
    expect(r.itens).toHaveLength(3);
    const ev2 = (dois.auditoria.registrar.mock.calls[0] as unknown as [unknown, { mudancas: Record<string, unknown> }])[1];
    expect(ev2.mudancas).toMatchObject({ canalTipo: null, canais: ['helena', 'simulado'], mensagens: 3 });
  });

  it('abrir a conversa audita conversa.visualizada só com ids', async () => {
    const { uc, auditoria } = montar();
    await uc.obter(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, 'conv-1');
    expect(auditoria.registrar).toHaveBeenCalledTimes(1);
    const evento = (auditoria.registrar.mock.calls[0] as unknown as [unknown, Record<string, unknown>])[1];
    expect(evento).toMatchObject({ tipo: 'conversa.visualizada', entidadeId: agenteId, tenantId, mudancas: { agenteId, conversaId: 'conv-1', papel: 'CLIENTE_GESTOR' } });
    expect(JSON.stringify(evento)).not.toMatch(/Maria|Oi|Olá/);
  });

  it('lista: nome do contato da última linha; nulo se não decifra; limite com teto', async () => {
    const base = { canalTipo: 'helena', primeiraEm: new Date(), ultimaEm: new Date(), mensagens: 2, falhas: 1, ultimaId: randomUUID(), ultimaCategoria: 'falha', ultimaVersao: 4 };
    const { uc, repositorio } = montar({
      resumos: [
        { ...base, conversaId: 'a', ultimoConteudoCifrado: cifrar(conteudo('Maria')) },
        { ...base, conversaId: 'b', ultimoConteudoCifrado: 'quebrado' },
      ],
    });
    const r = await uc.listar(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, { limite: 999, somenteFalhas: true });
    expect(r.itens.map((i) => i.contatoNome)).toEqual(['Maria', null]);
    expect(r.ate).toBe('2026-12-15T12:00:00.123456Z');
    expect(r.itens[0]).toMatchObject({ canalTipo: 'uppchannel', mensagens: 2, falhas: 1, ultimaCategoria: 'falha', ultimaVersao: 4 });
    expect(repositorio.listarConversas).toHaveBeenCalledWith(expect.anything(), agenteId, { limite: 50, somenteFalhas: true });
  });
});

describe('ConversasUseCase (auditoria da lista)', () => {
  const base = { canalTipo: 'helena', primeiraEm: new Date(), ultimaEm: new Date(), mensagens: 2, falhas: 1, ultimaId: randomUUID(), ultimaCategoria: 'falha', ultimaVersao: 4 };
  const resumos = [
    { ...base, conversaId: 'conv-sigilosa-1', ultimoConteudoCifrado: cifrar(conteudo('Maria')) },
    { ...base, conversaId: 'conv-sigilosa-2', ultimoConteudoCifrado: cifrar(conteudo('Joana')) },
  ];
  const evento = (a: { registrar: { mock: { calls: unknown[] } } }, i = 0) => (a.registrar.mock.calls[i] as unknown as [unknown, Record<string, unknown>])[1];

  it('cliente: audita conversa.lista_visualizada com contagem e flags, sem dado pessoal, cursor nem conversaId', async () => {
    const { uc, auditoria } = montar({ resumos });
    await uc.listar(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, { somenteFalhas: true, cursor: 'cursor-bruto.assinatura' });
    expect(auditoria.registrar).toHaveBeenCalledTimes(1);
    const ev = evento(auditoria);
    expect(ev).toMatchObject({
      tipo: 'conversa.lista_visualizada', entidade: 'agent', entidadeId: agenteId, tenantId,
      mudancas: { agenteId, empresa: tenantId, quantidade: 2, comCursor: true, somenteFalhas: true, papel: 'CLIENTE_GESTOR', visao: 'cliente' },
    });
    expect(JSON.stringify(ev)).not.toMatch(/Maria|Joana|conv-sigilosa|cursor-bruto|assinatura/);
  });

  it('primeira página: comCursor false e somenteFalhas false por padrão', async () => {
    const { uc, auditoria } = montar();
    await uc.listar(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, {});
    expect(evento(auditoria).mudancas).toMatchObject({ quantidade: 0, comCursor: false, somenteFalhas: false });
  });

  it('Upp: audita na empresa indicada com o papel e visao upp', async () => {
    const { uc, auditoria } = montar({ resumos });
    await uc.listar(ctxDe('UPP'), UPP, agenteId, {});
    expect(evento(auditoria)).toMatchObject({ tipo: 'conversa.lista_visualizada', tenantId, mudancas: { empresa: tenantId, papel: 'UPP', visao: 'upp', quantidade: 2 } });
  });

  it('se a auditoria falha, a lista não é devolvida', async () => {
    const { uc, auditoria } = montar({ resumos });
    auditoria.registrar.mockRejectedValueOnce(new Error('falha'));
    await expect(uc.listar(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, {})).rejects.toThrow('falha');
  });

  it('acesso negado ou agente inexistente não audita', async () => {
    const a = montar();
    await expect(a.uc.listar(ctxDe('CLIENTE_LEITOR'), CLIENTE, agenteId, {})).rejects.toBeInstanceOf(ErroProibido);
    const b = montar({ agenteExiste: false });
    await expect(b.uc.listar(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, {})).rejects.toBeInstanceOf(ErroNaoEncontrado);
    expect(a.auditoria.registrar).not.toHaveBeenCalled();
    expect(b.auditoria.registrar).not.toHaveBeenCalled();
  });
});

describe('ConversasUseCase (visão da Upp)', () => {
  it('só MASTER e UPP; o gestor recebe 403', async () => {
    const { uc } = montar();
    await expect(uc.obter(ctxDe('CLIENTE_GESTOR'), UPP, agenteId, 'conv-1')).rejects.toBeInstanceOf(ErroProibido);
  });

  it('empresa inexistente: 404', async () => {
    const { uc } = montar({ empresaExiste: false });
    await expect(uc.listar(ctxDe('MASTER'), UPP, agenteId, {})).rejects.toBeInstanceOf(ErroNaoEncontrado);
  });

  it('recebe ferramentas, trechos e o nome da equipe, no escopo da empresa indicada, e audita com o papel', async () => {
    const { uc, agentes, repositorio, auditoria } = montar();
    const r = await uc.obter(ctxDe('UPP'), UPP, agenteId, 'conv-1');
    const item = r.itens[0]!;
    expect(item.ferramentas).toEqual([{ nome: 'consultar_base', argumentos: {}, resultado: 'r' }]);
    expect(item.trechos).toEqual([{ fonte: 'Doc.pdf', texto: 'trecho' }]);
    expect(item.acoes![0]!.detalhe).toContain('"Vendas"');
    const ctxUsado = (agentes.obterResumos.mock.calls[0] as unknown as [ContextoAcesso])[0];
    expect(ctxUsado.tenantId).toBe(tenantId);
    expect(ctxUsado.ehGlobal).toBe(false);
    expect((repositorio.linhasDaConversa.mock.calls[0] as unknown as [ContextoAcesso])[0].tenantId).toBe(tenantId);
    const evento = (auditoria.registrar.mock.calls[0] as unknown as [unknown, Record<string, unknown>])[1];
    expect(evento).toMatchObject({ tipo: 'conversa.visualizada', tenantId, mudancas: { papel: 'UPP', visao: 'upp' } });
  });
});

describe('telefone do contato: só a Upp vê', () => {
  const TEL = '+55 48 99999-0000';
  const comTelefone = (): ConteudoRastro => ({ ...conteudo(), contato: { nome: 'Maria', telefone: TEL } });
  const resumo = (cifrado: string): ResumoConversaRastro => ({
    conversaId: 'conv-1', canalTipo: 'simulado', primeiraEm: new Date(), ultimaEm: new Date(), mensagens: 1, falhas: 0,
    ultimaId: randomUUID(), ultimaCategoria: 'respondido', ultimaVersao: 3, ultimoConteudoCifrado: cifrado,
  });

  it('detalhe: a Upp recebe o telefone e a auditoria marca telefoneExibido; o cliente não recebe nem a chave', async () => {
    const linhas = [linha({ conteudoCifrado: cifrar(comTelefone()) })];
    const upp = montar({ linhas });
    const d = await upp.uc.obter(ctxDe('MASTER'), UPP, agenteId, 'conv-1');
    expect(d.contatoTelefone).toBe(TEL);
    expect(upp.auditoria.registrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ mudancas: expect.objectContaining({ telefoneExibido: true }) }));
    expect(JSON.stringify(upp.auditoria.registrar.mock.calls)).not.toContain('99999');

    const cliente = montar({ linhas });
    const c = await cliente.uc.obter(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, 'conv-1');
    expect('contatoTelefone' in c).toBe(false);
    expect(JSON.stringify(c)).not.toContain('99999');
  });

  it('detalhe da Upp: linha antiga sem telefone devolve nulo; usa o da linha mais recente que o tem', async () => {
    const velha = linha({ conteudoCifrado: cifrar(conteudo()) });
    expect((await montar({ linhas: [velha] }).uc.obter(ctxDe('UPP'), UPP, agenteId, 'conv-1')).contatoTelefone).toBeNull();
    const nova = linha({ conteudoCifrado: cifrar(comTelefone()) });
    expect((await montar({ linhas: [nova, velha] }).uc.obter(ctxDe('UPP'), UPP, agenteId, 'conv-1')).contatoTelefone).toBe(TEL);
  });

  it('lista: a Upp recebe o telefone de cada conversa; o cliente não', async () => {
    const resumos = [resumo(cifrar(comTelefone()))];
    const upp = await montar({ resumos }).uc.listar(ctxDe('MASTER'), UPP, agenteId, {});
    expect(upp.itens[0]!.contatoTelefone).toBe(TEL);
    const cliente = await montar({ resumos }).uc.listar(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, {});
    expect('contatoTelefone' in cliente.itens[0]!).toBe(false);
    expect(JSON.stringify(cliente)).not.toContain('99999');
  });
});

describe('telefone de conversa antiga: consulta à sessão no Uppchannel (só Upp, só detalhe)', () => {
  const TEL = '+5548999990000';
  const antiga = (mudar: Partial<LinhaRastro> = {}) => linha({ canalTipo: 'helena', conversaId: 'sessao-1', ...mudar });
  const comTelefone = (): ConteudoRastro => ({ ...conteudo(), contato: { nome: 'Maria', telefone: '+55 48 98888-0000' } });

  it('conversa do Uppchannel sem telefone guardado: consulta a sessão pelo conversaId e marca a origem uppchannel', async () => {
    const m = montar({ linhas: [antiga()], telefoneNoCanal: async () => TEL });
    const ctx = ctxDe('UPP');
    const d = await m.uc.obter(ctx, UPP, agenteId, 'sessao-1');
    expect(d).toMatchObject({ contatoTelefone: TEL, contatoTelefoneOrigem: 'uppchannel' });
    expect(m.canais.consultarTelefoneDaSessao).toHaveBeenCalledTimes(1);
    const [ctxUsado, canal, sessao] = m.canais.consultarTelefoneDaSessao.mock.calls[0] as unknown as [ContextoAcesso, string, string];
    // Na empresa da conversa (escopo da Upp), com o canal gravado e o id da sessão.
    expect(ctxUsado.tenantId).toBe(tenantId);
    expect([canal, sessao]).toEqual(['helena', 'sessao-1']);
  });

  it('também com o tipo "uppchannel" gravado', async () => {
    const m = montar({ linhas: [antiga({ canalTipo: 'uppchannel' })], telefoneNoCanal: async () => TEL });
    expect((await m.uc.obter(ctxDe('MASTER'), UPP, agenteId, 'sessao-1')).contatoTelefone).toBe(TEL);
  });

  it('com telefone guardado em alguma linha: não consulta o canal e a origem é rastro', async () => {
    const m = montar({ linhas: [antiga({ conteudoCifrado: cifrar(comTelefone()) }), antiga()], telefoneNoCanal: async () => TEL });
    const d = await m.uc.obter(ctxDe('UPP'), UPP, agenteId, 'sessao-1');
    expect(d).toMatchObject({ contatoTelefone: '+55 48 98888-0000', contatoTelefoneOrigem: 'rastro' });
    expect(m.canais.consultarTelefoneDaSessao).not.toHaveBeenCalled();
    expect(m.auditoria.registrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ mudancas: expect.not.objectContaining({ telefoneConsultadoNoCanal: true }) }));
  });

  it('cliente nunca dispara a consulta nem recebe as chaves de telefone', async () => {
    const m = montar({ linhas: [antiga()], telefoneNoCanal: async () => TEL });
    const d = await m.uc.obter(ctxDe('CLIENTE_GESTOR'), CLIENTE, agenteId, 'sessao-1');
    expect(m.canais.consultarTelefoneDaSessao).not.toHaveBeenCalled();
    expect('contatoTelefone' in d).toBe(false);
    expect('contatoTelefoneOrigem' in d).toBe(false);
    expect(JSON.stringify(d)).not.toContain('99999');
  });

  it('a lista nunca consulta o canal (seriam N chamadas)', async () => {
    const resumo: ResumoConversaRastro = {
      conversaId: 'sessao-1', canalTipo: 'helena', primeiraEm: new Date(), ultimaEm: new Date(), mensagens: 1, falhas: 0,
      ultimaId: randomUUID(), ultimaCategoria: 'respondido', ultimaVersao: 3, ultimoConteudoCifrado: cifrar(conteudo()),
    };
    const m = montar({ resumos: [resumo], telefoneNoCanal: async () => TEL });
    const lista = await m.uc.listar(ctxDe('UPP'), UPP, agenteId, {});
    expect(lista.itens[0]!.contatoTelefone).toBeNull();
    expect(m.canais.consultarTelefoneDaSessao).not.toHaveBeenCalled();
  });

  it('canal simulado: não consulta', async () => {
    const m = montar({ linhas: [linha()], telefoneNoCanal: async () => TEL });
    const d = await m.uc.obter(ctxDe('UPP'), UPP, agenteId, 'conv-1');
    expect(d).toMatchObject({ contatoTelefone: null, contatoTelefoneOrigem: null });
    expect(m.canais.consultarTelefoneDaSessao).not.toHaveBeenCalled();
  });

  it('canal sem telefone (null) ou API que lança: telefone nulo, sem derrubar o detalhe', async () => {
    const nulo = montar({ linhas: [antiga()], telefoneNoCanal: async () => null });
    expect(await nulo.uc.obter(ctxDe('UPP'), UPP, agenteId, 'sessao-1')).toMatchObject({ contatoTelefone: null, contatoTelefoneOrigem: null });
    const lanca = montar({
      linhas: [antiga()],
      telefoneNoCanal: async () => {
        throw new Error('falhou');
      },
    });
    const d = await lanca.uc.obter(ctxDe('UPP'), UPP, agenteId, 'sessao-1');
    expect(d).toMatchObject({ contatoTelefone: null, contatoTelefoneOrigem: null });
    expect(d.itens).toHaveLength(1);
  });

  it('auditoria marca telefoneConsultadoNoCanal sem o número, e registra antes de devolver', async () => {
    const m = montar({ linhas: [antiga()], telefoneNoCanal: async () => TEL });
    await m.uc.obter(ctxDe('UPP'), UPP, agenteId, 'sessao-1');
    expect(m.auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ tipo: 'conversa.visualizada', mudancas: expect.objectContaining({ telefoneExibido: true, telefoneConsultadoNoCanal: true }) }),
    );
    expect(JSON.stringify(m.auditoria.registrar.mock.calls)).not.toContain('99999');
    // Auditoria que falha: o número consultado não sai.
    const falha = montar({ linhas: [antiga()], telefoneNoCanal: async () => TEL });
    falha.auditoria.registrar.mockRejectedValueOnce(new Error('sem auditoria'));
    await expect(falha.uc.obter(ctxDe('UPP'), UPP, agenteId, 'sessao-1')).rejects.toThrow('sem auditoria');
  });
});
