import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAMPOS_PERMISSAO } from '../domain/config-agente';
import { compararConfigs, compararPorEtapa } from '../domain/services/comparar-configs';
import { type ContextoResumo, diferenca, resumo, resumoPorEtapa } from '../domain/services/resumo-por-etapa';
import { ETAPAS_DO_EDITOR, ROTULO_CAMPO, TITULO_ETAPA, TITULO_OBJETIVO_ESTEIRA, etapaDoEditor } from '../domain/services/rotulos-campos';
import { configDeTeste } from './fixtures';

// Comparador por etapa (DEV-366, docs/especificacoes/dev-366-comparador-por-etapa.md, seção 9). O número no título é o do caso de aceite.
type Config = Record<string, any>;
const NOVOS = ['regras.temasEvitar', 'regras.informacoesMencionar', 'horarios.faixas', 'horarios.mensagemFora'];

const PERGUNTAS: ContextoResumo['objetivos'][number]['perguntas'] = [
  { id: 'cidade', texto: 'Em que cidade?', tipo: 'texto' },
  { id: 'sabado', texto: 'Atende no sábado?', tipo: 'sim_nao' },
  { id: 'canais', texto: 'Quais canais?', tipo: 'multipla', opcoes: [{ id: 'a', texto: 'WhatsApp' }, { id: 'b', texto: 'Telefone' }] },
  { id: 'prazo', texto: 'Qual o prazo?', tipo: 'escolha', opcoes: [{ id: 'op-1', texto: 'Uma semana' }, { id: 'op-2', texto: 'Um mês' }] },
  { id: 'assuntos', texto: 'O que perguntar?', tipo: 'multipla', opcoes: [{ id: 'op-1', texto: 'Orçamento' }, { id: 'op-2', texto: 'Urgência' }, { id: 'op-3', texto: 'Endereço' }] },
  { id: 'agenda', texto: 'Link da agenda', tipo: 'link' },
];
const contexto = (extra: Partial<ContextoResumo> = {}): ContextoResumo => ({
  permissoes: Object.fromEntries([...CAMPOS_PERMISSAO, ...NOVOS].map((c) => [c, 'edicao' as const])),
  objetivos: [
    { id: 'agendar', titulo: 'Agendar visitas', perguntas: PERGUNTAS },
    { id: 'vender', titulo: 'Vender mais', perguntas: [] },
  ],
  nomesHabilidades: { consultar_base: 'Consultar base de conhecimento', consultar_contato: 'Consultar contato', transferir_para_equipe: 'Transferir para equipe' },
  nomesProvedores: { p1: 'OpenAI' },
  ...extra,
});
const sem = (...campos: string[]): ContextoResumo => {
  const c = contexto();
  return { ...c, permissoes: Object.fromEntries(Object.entries(c.permissoes).filter(([k]) => !campos.includes(k))) };
};

const copia = () => JSON.parse(JSON.stringify(configDeTeste())) as Config;
/** Cópia da config de teste com um campo trocado (`undefined` = ausente). */
function com(campo: string, valor: unknown, base: Config = copia()): Config {
  const [secao, nome] = campo.split('.') as [string, string];
  return { ...base, [secao]: { ...(base[secao] ?? {}), [nome]: valor } };
}
/** Todas as mudanças de `campo` entre `de` e `para`. */
const mudar = (campo: string, de: unknown, para: unknown, ctx = contexto()) => compararPorEtapa(com(campo, de), com(campo, para), ctx).flatMap((e) => e.mudancas);
const itens = (campo: string, de: unknown, para: unknown, ctx = contexto()) => mudar(campo, de, para, ctx).flatMap((m) => (m.itens ?? []).map((i) => [i.tipo, i.texto]));
const itemDoResumo = (config: Config, campo: string, ctx = contexto()) => resumo(etapaDoEditor(campo), config, ctx)?.itens.find((i) => i.campo === campo);

describe('9.1 adição, remoção, edição e ordem', () => {
  it('1: tom proximo → formal é uma edição na etapa do tom e da identidade, com o nome do tom', () => {
    expect(compararPorEtapa(com('tom.preset', 'proximo'), com('tom.preset', 'formal'), contexto())).toEqual([
      {
        etapa: 'identidade',
        titulo: 'Como o seu agente se apresenta',
        mudancas: [
          {
            campo: 'tom.preset',
            rotulo: 'Estilo de tom',
            tipo: 'editado',
            antes: { texto: 'Natural e Próximo', bruto: 'proximo' },
            depois: { texto: 'Formal e Objetivo', bruto: 'formal' },
            de: 'proximo',
            para: 'formal',
          },
        ],
      },
    ]);
  });

  it('2: mudar só a ordem das regras não é mudança (`compararConfigs` continua mostrando)', () => {
    expect(mudar('regras.cliente', ['A', 'B'], ['B', 'A'])).toEqual([]);
    expect(compararConfigs(com('regras.cliente', ['A', 'B']), com('regras.cliente', ['B', 'A'])).map((d) => d.campo)).toEqual(['regras.cliente']);
  });

  it('3: regra nova é um item adicionado; o campo já preenchido conta como editado', () => {
    const [m] = mudar('regras.cliente', ['A', 'B'], ['A', 'B', 'C']);
    expect(m).toMatchObject({ tipo: 'editado', antes: { texto: '2 itens', itens: ['A', 'B'] }, depois: { texto: '3 itens', itens: ['A', 'B', 'C'] } });
    expect(m!.itens).toEqual([{ tipo: 'adicionado', texto: 'C' }]);
  });

  it('4: tema a evitar que saiu é um item removido, sem "depois"', () => {
    const transfere = com('habilidades.ativas', ['transferir_para_equipe']);
    const [m] = compararPorEtapa(com('regras.temasEvitar', ['Política'], transfere), com('regras.temasEvitar', [], transfere), contexto())[0]!.mudancas;
    expect(m).toMatchObject({ tipo: 'removido', antes: { texto: '1 item', itens: ['Política'] }, itens: [{ tipo: 'removido', texto: 'Política' }] });
    expect(m).not.toHaveProperty('depois');
  });

  it('5: item reescrito aparece como removido e adicionado (João, 21/12)', () => {
    const [m] = mudar('regras.informacoesMencionar', ['Frete grátis acima de R$ 200', 'Garantia de 90 dias'], ['Frete grátis acima de R$ 250', 'Garantia de 90 dias']);
    expect(m).toMatchObject({ rotulo: 'Sempre mencionar', tipo: 'editado' });
    expect(m!.itens).toEqual([
      { tipo: 'removido', texto: 'Frete grátis acima de R$ 200' },
      { tipo: 'adicionado', texto: 'Frete grátis acima de R$ 250' },
    ]);
  });

  it('6: habilidade nova aparece pelo nome, nunca pela chave', () => {
    expect(itens('habilidades.ativas', ['consultar_base'], ['consultar_base', 'transferir_para_equipe'])).toEqual([['adicionado', 'Transferir para equipe']]);
    expect(itens('habilidades.ativas', [], ['saiu_do_catalogo'])).toEqual([['adicionado', 'Habilidade indisponível']]);
  });

  it('7: mudar só a ordem das regras de conduta não é mudança; ligar uma mostra o texto dela', () => {
    expect(mudar('regras.conduta', ['direta', 'foco'], ['foco', 'direta'])).toEqual([]);
    expect(itens('regras.conduta', ['direta'], ['direta', 'foco'])).toEqual([['adicionado', 'Mantenha o foco no assunto principal e recuse desvios com gentileza.']]);
  });

  it('8: encerramento esvaziado é removido, com o texto antigo em "antes"; o caminho inverso é adicionado, sem "antes"', () => {
    const [saiu] = mudar('identidade.encerramento', 'Até logo!', '');
    expect(saiu).toMatchObject({ tipo: 'removido', antes: { texto: 'Até logo!' }, de: 'Até logo!' });
    expect(saiu).not.toHaveProperty('depois');
    const [entrou] = mudar('identidade.encerramento', '', 'Até logo!');
    expect(entrou).toMatchObject({ tipo: 'adicionado', depois: { texto: 'Até logo!' } });
    expect(entrou).not.toHaveProperty('antes');
  });

  it('9: memória ausente vale "sessao"; a troca de verdade é uma edição', () => {
    const { memoria: _m, ...antiga } = copia();
    expect(compararPorEtapa(antiga, com('memoria.modo', 'sessao'), contexto())).toEqual([]);
    expect(compararPorEtapa(antiga, com('memoria.modo', 'contato'), contexto())[0]!.mudancas[0]).toMatchObject({
      tipo: 'editado',
      antes: { texto: 'Só durante o atendimento' },
      depois: { texto: 'Por contato, durante 30 dias' },
    });
  });

  it('10: ausente e vazio são o mesmo estado (versão antiga sem os campos novos)', () => {
    expect(compararPorEtapa(copia(), copia(), contexto())).toEqual([]);
    for (const [campo, vazio] of [['horarios.faixas', []], ['horarios.mensagemFora', '  '], ['regras.temasEvitar', []], ['regras.informacoesMencionar', ['  ']], ['identidade.encerramento', ''], ['habilidades.acoes', {}], ['objetivo.respostas', {}]] as const) {
      expect(mudar(campo, undefined, vazio), campo).toEqual([]);
    }
  });

  it('11: no histórico, ordem e espaços não geram nada', () => {
    expect(mudar('regras.cliente', ['Não dê desconto', 'B'], ['b', '  não  dê desconto '])).toEqual([]);
    expect(mudar('identidade.saudacao', 'Olá, tudo bem?', '  Olá,  tudo bem? ')).toEqual([]);
  });

  it('texto solto: maiúscula e quebra de linha contam como edição', () => {
    expect(mudar('identidade.saudacao', 'olá', 'Olá')).toHaveLength(1);
    expect(mudar('identidade.saudacao', 'Olá\nTudo bem?', 'Olá Tudo bem?')).toHaveLength(1);
  });

  it('interruptores: ligar é edição; texto guardado com o interruptor desligado não conta', () => {
    const [m] = mudar('ia.instrucoes', { ativas: false, texto: '' }, { ativas: true, texto: 'Fale pouco' });
    expect(m).toMatchObject({ tipo: 'editado', antes: { texto: 'Desativadas' }, depois: { texto: 'Ativadas: Fale pouco' } });
    expect(mudar('ia.instrucoes', { ativas: false, texto: 'a' }, { ativas: false, texto: 'b' })).toEqual([]);
    expect(mudar('ia.tetoTokens', { ativo: false, valor: 1 }, { ativo: true, valor: 3000 })[0]).toMatchObject({ antes: { texto: 'Sem limite' }, depois: { texto: 'Limite de 3000' } });
    expect(mudar('ia.envio', { modo: 'imediato', atrasoSegundos: 0 }, { modo: 'atraso', atrasoSegundos: 1 })[0]).toMatchObject({ antes: { texto: 'Imediatamente' }, depois: { texto: '1 segundo' } });
    expect(mudar('identidade.assinar', false, true)[0]).toMatchObject({ tipo: 'editado', antes: { texto: 'Não' }, depois: { texto: 'Sim' } });
  });

  it('perguntas do objetivo: casadas pelo id, com o texto da pergunta', () => {
    expect(
      itens('objetivo.respostas', { cidade: 'Campinas', canais: ['a', 'b'] }, { cidade: 'Santos', sabado: false, canais: ['b', 'a'] }),
    ).toEqual([
      ['editado', 'Em que cidade?: Campinas → Santos'],
      ['adicionado', 'Atende no sábado?: Não'],
    ]);
    expect(mudar('objetivo.id', 'agendar', 'vender')[0]).toMatchObject({ antes: { texto: 'Agendar visitas' }, depois: { texto: 'Vender mais' } });
  });

  it('configuração das ações: casada pela habilidade; vazia vale como ausente', () => {
    const destino = (nome: string) => ({ transferir_para_equipe: { destinos: [{ chave: nome.toLowerCase(), id: `id-${nome}`, nome }] } });
    expect(itens('habilidades.acoes', destino('Vendas'), destino('Suporte'))).toEqual([['editado', 'Transferir para equipe: limitado a Vendas → limitado a Suporte']]);
    expect(itens('habilidades.acoes', undefined, destino('Vendas'))).toEqual([['adicionado', 'Transferir para equipe: limitado a Vendas']]);
    expect(mudar('habilidades.acoes', undefined, { transferir_para_equipe: { destinos: [] } })).toEqual([]);
    // Mesmo texto dos dois lados (só o id do destino mudou): diz que mudou, sem repetir o mesmo antes e depois.
    const outroId = { transferir_para_equipe: { destinos: [{ chave: 'vendas', id: 'outro', nome: 'Vendas' }] } };
    expect(itens('habilidades.acoes', destino('Vendas'), outroId)).toEqual([['editado', 'Transferir para equipe: configuração alterada']]);
  });
});

describe('respostas do objetivo guardadas pelo id da opção (21/12)', () => {
  const R = 'objetivo.respostas';
  const linhas = (respostas: Config, ctx = contexto()) => itemDoResumo(com(R, respostas, com('objetivo.id', 'agendar')), R, ctx)!.valor.itens;

  it('escolha: mostra o texto da opção, no resumo e na mudança', () => {
    expect(linhas({ prazo: 'op-1' })).toEqual(['Qual o prazo?: Uma semana']);
    expect(itens(R, { prazo: 'op-1' }, { prazo: 'op-2' })).toEqual([['editado', 'Qual o prazo?: Uma semana → Um mês']]);
  });

  it('várias opções: o texto de cada uma, na ordem do catálogo, sem contar mudança de ordem', () => {
    expect(linhas({ assuntos: ['op-3', 'op-1'] })).toEqual(['O que perguntar?: Orçamento, Endereço']);
    expect(itens(R, { assuntos: ['op-3', 'op-1'] }, { assuntos: ['op-1', 'op-3'] })).toEqual([]);
    expect(itens(R, { assuntos: ['op-1'] }, { assuntos: ['op-1', 'op-2'] })).toEqual([['editado', 'O que perguntar?: Orçamento → Orçamento, Urgência']]);
  });

  it('"Outro": mostra o texto digitado, por último e sem o prefixo; vazio não conta', () => {
    expect(linhas({ assuntos: ['outro:  Tem   garagem? ', 'op-2'] })).toEqual(['O que perguntar?: Urgência, Tem garagem?']);
    expect(itens(R, { assuntos: ['outro:Garagem'] }, { assuntos: ['outro:Quintal'] })).toEqual([['editado', 'O que perguntar?: Garagem → Quintal']]);
    expect(itens(R, { assuntos: ['op-1', 'outro: '] }, { assuntos: ['op-1'] })).toEqual([]);
  });

  it('link e texto livre saem como foram escritos, mesmo começando por "outro:"', () => {
    expect(linhas({ agenda: ' https://exemplo.com/a ', cidade: 'outro: Campinas' })).toEqual(['Link da agenda: https://exemplo.com/a', 'Em que cidade?: outro: Campinas']);
    expect(itens(R, { agenda: 'https://exemplo.com/a' }, { agenda: 'https://exemplo.com/b' })).toEqual([['editado', 'Link da agenda: https://exemplo.com/a → https://exemplo.com/b']]);
  });

  it('versão antiga com o texto e nova com o id da mesma opção: nenhuma mudança', () => {
    expect(mudar(R, { prazo: 'Uma semana', assuntos: ['Endereço', 'Orçamento'] }, { prazo: 'op-1', assuntos: ['op-1', 'op-3'] })).toEqual([]);
    expect(itens(R, { prazo: 'Uma semana' }, { prazo: 'op-2' })).toEqual([['editado', 'Qual o prazo?: Uma semana → Um mês']]);
  });

  it('opção que saiu do catálogo: texto neutro, nunca o id', () => {
    expect(linhas({ prazo: 'op-9', assuntos: ['op-7', 'op-1', 'op-8'] })).toEqual(['Qual o prazo?: Opção indisponível', 'O que perguntar?: Orçamento, Opção indisponível']);
    expect(itens(R, { prazo: 'op-9' }, { prazo: 'op-1' })).toEqual([['editado', 'Qual o prazo?: Opção indisponível → Uma semana']]);
    expect(itens(R, { prazo: 'op-9' }, { prazo: 'op-9' })).toEqual([]);
    // Duas opções diferentes que saíram: mudou, sem repetir o mesmo antes e depois.
    expect(itens(R, { prazo: 'op-8' }, { prazo: 'op-9' })).toEqual([['editado', 'Qual o prazo?: resposta alterada']]);
  });

  it('pergunta que saiu do catálogo: o texto livre aparece, o id de opção não', () => {
    expect(linhas({ antiga: 'Campinas', velha: 'op-a1b2c3', marcadas: ['op-1', 'outro:Garagem'] })).toEqual([
      'Pergunta do objetivo: Campinas',
      'Pergunta do objetivo: Opção indisponível',
      'Pergunta do objetivo: Garagem, Opção indisponível',
    ]);
    // A Upp trocou o tipo da pergunta de escolha para texto: o id guardado também não aparece.
    expect(linhas({ cidade: 'op-1' })).toEqual(['Em que cidade?: Opção indisponível']);
  });

  it('a mesma pergunta em dois objetivos com opções diferentes: vale a do objetivo escolhido em cada versão', () => {
    const pergunta = (texto: string) => [{ id: 'prazo', texto: 'Qual o prazo?', tipo: 'escolha' as const, opcoes: [{ id: 'op-1', texto }] }];
    const ctx = contexto({ objetivos: [{ id: 'agendar', titulo: 'Agendar visitas', perguntas: pergunta('Um dia') }, { id: 'vender', titulo: 'Vender mais', perguntas: pergunta('Um ano') }] });
    const config = (objetivo: string) => com(R, { prazo: 'op-1' }, com('objetivo.id', objetivo));
    expect(itemDoResumo(config('vender'), R, ctx)!.valor.itens).toEqual(['Qual o prazo?: Um ano']);
    const mudanca = compararPorEtapa(config('agendar'), config('vender'), ctx)[0]!.mudancas.find((m) => m.campo === R)!;
    expect(mudanca.itens).toEqual([{ tipo: 'editado', texto: 'Qual o prazo?: Um dia → Um ano' }]);
  });
});

describe('9.2 papel e modelo', () => {
  it('12 e 13: campo oculto não aparece nem é contado; com todos ocultos, a etapa some', () => {
    const [a, b] = [com('ia.temperatura', 0.3), com('ia.temperatura', 0.7)];
    expect(compararPorEtapa(a, b, sem('ia.temperatura'))).toEqual([]);
    expect(JSON.stringify(resumoPorEtapa(b, sem('ia.temperatura')))).not.toMatch(/emperatura|0,7/);
    expect(compararPorEtapa(a, b, contexto())[0]!.mudancas[0]).toMatchObject({ antes: { texto: '0,3 (restrito)' }, depois: { texto: '0,7 (criativo)' } });
    const semRespostas = sem(...CAMPOS_PERMISSAO.filter((c) => etapaDoEditor(c) === 'respostas'));
    expect(resumo('respostas', b, semRespostas)).toBeNull();
    expect(diferenca('respostas', a, b, semRespostas)).toBeNull();
    expect(resumoPorEtapa(b, semRespostas).map((e) => e.etapa)).not.toContain('respostas');
  });

  it('a configuração das ações segue a permissão de habilidades.ativas', () => {
    const cfg = com('habilidades.acoes', { transferir_para_equipe: { destinos: [{ chave: 'v', id: '1', nome: 'Vendas' }] } });
    expect(compararPorEtapa(copia(), cfg, sem('habilidades.ativas'))).toEqual([]);
    expect(resumo('habilidades', cfg, sem('habilidades.ativas'))).toBeNull();
  });

  it('14: campo em leitura aparece no resumo com editavel false', () => {
    const c = contexto();
    const leitura = { ...c, permissoes: { ...c.permissoes, 'tom.preset': 'leitura' as const } };
    expect(resumo('identidade', copia(), leitura)!.itens.filter((i) => i.campo === 'tom.preset')).toEqual([{ campo: 'tom.preset', rotulo: 'Estilo de tom', valor: { texto: 'Natural e Próximo', bruto: 'proximo' }, editavel: false }]);
    expect(itemDoResumo(copia(), 'tom.preset')!.editavel).toBe(true);
  });

  it('15: modelo sem base de conhecimento não gera linha', () => {
    const b = com('conhecimento.bases', [{ baseId: 'x', baseNome: 'X', revisaoId: 'r', numero: 1 }]);
    expect(compararPorEtapa(copia(), b, sem('conhecimento.bases'))).toEqual([]);
    expect(resumo('conhecimento', b, sem('conhecimento.bases'))).toBeNull();
  });

  it('16: modelo sem objetivos não gera linha de objetivo; objetivo único, já escolhido e sem perguntas, também não', () => {
    const [a, b] = [com('objetivo.id', null), com('objetivo.id', 'vender')];
    expect(compararPorEtapa(a, b, contexto({ objetivos: [] }))).toEqual([]);
    expect(resumo('objetivo', b, contexto({ objetivos: [] }))).toBeNull();
    const unico = contexto({ objetivos: [{ id: 'vender', titulo: 'Vender mais', perguntas: [] }] });
    expect(resumo('objetivo', b, unico)).toBeNull();
    // Na comparação basta a etapa existir em um dos lados: aqui, a escolha do objetivo é a mudança.
    expect(compararPorEtapa(a, b, unico).map((e) => e.etapa)).toEqual(['objetivo']);
  });

  it('17: o que não é configuração (prompt, execução, meta) nunca entra', () => {
    const b = { ...copia(), promptCompilado: 'SEGREDO', execucao: { x: 'SEGREDO' }, meta: { x: 'SEGREDO' } };
    expect(compararPorEtapa(copia(), b, contexto())).toEqual([]);
    expect(JSON.stringify(resumoPorEtapa(b, contexto()))).not.toContain('SEGREDO');
  });

  it('temas a evitar: sem a transferência ligada, o campo não aparece e não conta como removido', () => {
    const lado = (ativas: string[], temas: string[]) => com('regras.temasEvitar', temas, com('habilidades.ativas', ativas));
    const [ligada, desligada] = [lado(['transferir_para_equipe'], ['Política']), lado([], [])];
    expect(compararPorEtapa(ligada, desligada, contexto()).map((e) => e.etapa)).toEqual(['habilidades']);
    expect(itemDoResumo(ligada, 'regras.temasEvitar')!.valor.itens).toEqual(['Política']);
    expect(itemDoResumo(lado([], ['Política']), 'regras.temasEvitar')).toBeUndefined();
    expect(compararPorEtapa(desligada, ligada, contexto()).map((e) => e.etapa)).toEqual(['regras', 'habilidades']);
  });
});

describe('9.3 etapas e campos novos', () => {
  const f = (dia: number, inicio: string, fim: string) => ({ dia, inicio, fim });

  it('19: dia com faixa diferente é editado, com antes e depois', () => {
    const [e] = compararPorEtapa(com('horarios.faixas', [f(1, '08:00', '18:00')]), com('horarios.faixas', [f(1, '08:00', '17:00')]), contexto());
    expect(e).toMatchObject({ etapa: 'horarios', titulo: 'Horário da equipe' });
    expect(e!.mudancas[0]!.itens).toEqual([{ tipo: 'editado', texto: 'Segunda: 08:00 às 18:00 → 08:00 às 17:00' }]);
  });

  it('20: faixas que encostam valem como uma; o resumo vai de segunda a domingo, e 24:00 fica 24:00', () => {
    const separadas = [f(1, '12:00', '14:00'), f(0, '20:00', '24:00'), f(1, '08:00', '12:00'), f(2, '13:00', '18:00'), f(2, '08:00', '12:00')];
    expect(itemDoResumo(com('horarios.faixas', separadas), 'horarios.faixas')!.valor).toMatchObject({
      texto: '3 dias com atendimento',
      itens: ['Segunda: 08:00 às 14:00', 'Terça: 08:00 às 12:00 e 13:00 às 18:00', 'Quarta: Sem atendimento', 'Quinta: Sem atendimento', 'Sexta: Sem atendimento', 'Sábado: Sem atendimento', 'Domingo: 20:00 às 24:00'],
    });
    expect(mudar('horarios.faixas', [f(1, '08:00', '12:00'), f(1, '12:00', '14:00')], [f(1, '08:00', '14:00')])).toEqual([]);
  });

  it('21: dia que ganha faixa é adicionado; dia que perde todas é removido ("Sem atendimento")', () => {
    expect(itens('horarios.faixas', [f(3, '08:00', '18:00')], [f(2, '08:00', '18:00')])).toEqual([
      ['adicionado', 'Terça: 08:00 às 18:00'],
      ['removido', 'Quarta: 08:00 às 18:00 → Sem atendimento'],
    ]);
  });

  it('22: valor longo é cortado em 200 caracteres no texto e segue inteiro em bruto, de e para', () => {
    const longo = 'a'.repeat(300);
    const [m] = mudar('horarios.mensagemFora', 'Voltamos já.', longo);
    expect(m).toMatchObject({ tipo: 'editado', antes: { texto: 'Voltamos já.' }, para: longo });
    expect(m!.depois).toEqual({ texto: `${'a'.repeat(199)}…`, bruto: longo });
    expect(mudar('horarios.mensagemFora', longo, `${longo}b`), 'a diferença depois do corte ainda conta').toHaveLength(1);
  });

  it('23: ordem das etapas, com o horário entre Conhecimento e Habilidades (João, 21/12)', () => {
    const ordem = ['quem', 'objetivo', 'identidade', 'regras', 'conhecimento', 'horarios', 'habilidades', 'respostas'];
    expect([...ETAPAS_DO_EDITOR]).toEqual(ordem);
    expect(resumoPorEtapa(copia(), contexto()).map((e) => e.etapa)).toEqual(ordem);
    expect(etapaDoEditor('horarios.faixas')).toBe('horarios');
    expect(etapaDoEditor('horarios.mensagemFora')).toBe('horarios');
  });

  it('tom e identidade: uma etapa só, com o tom, a saudação, o encerramento e o assinar, nesta ordem (E4.2)', () => {
    const campos = (r: ReturnType<typeof resumo>) => r!.itens.map((i) => i.campo);
    expect(campos(resumo('identidade', copia(), contexto()))).toEqual(['tom.preset', 'identidade.saudacao', 'identidade.encerramento', 'identidade.assinar']);
    const b = com('tom.preset', 'formal');
    b.identidade = { ...b.identidade, saudacao: 'Outra saudação.' };
    expect(compararPorEtapa(com('tom.preset', 'proximo'), b, contexto()).map((e) => [e.etapa, e.mudancas.map((m) => m.campo)])).toEqual([['identidade', ['tom.preset', 'identidade.saudacao']]]);
  });

  it('Gestores: o assinar desligado não aparece no resumo; ligado, aparece, e desligar conta como mudança (E4.2)', () => {
    const gestor = contexto({ conversaComGestor: true });
    const campos = (v: boolean) => resumo('identidade', com('identidade.assinar', v), gestor)!.itens.map((i) => i.campo);
    expect(campos(false)).not.toContain('identidade.assinar');
    expect(campos(true)).toContain('identidade.assinar');
    expect(compararPorEtapa(com('identidade.assinar', true), com('identidade.assinar', false), gestor).flatMap((e) => e.mudancas.map((m) => m.campo))).toEqual(['identidade.assinar']);
  });

  it('campo novo sem permissão no perfil não aparece; o horário da equipe não tem folha de permissão e aparece sempre', () => {
    const texto = JSON.stringify(resumoPorEtapa(copia(), sem(...NOVOS)));
    for (const campo of NOVOS) expect(texto.includes(campo), campo).toBe(campo.startsWith('horarios.'));
    expect(texto).toContain('Horário da equipe');
  });

  it('24: todo campo tem rótulo na API, e o dicionário do web não tem rótulo diferente nem desconhecido', () => {
    for (const campo of [...CAMPOS_PERMISSAO, ...NOVOS]) expect(ROTULO_CAMPO[campo], campo).toBeTruthy();
    const web = readFileSync(join(__dirname, '../../../../../web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts'), 'utf8');
    const bloco = /export const ROTULO_CAMPO[^{]*\{([\s\S]*?)\n\};/.exec(web)![1]!;
    const doWeb = [...bloco.matchAll(/'([\w.]+)': '([^']*)'/g)].map((m) => [m[1]!, m[2]!] as const);
    expect(doWeb.length).toBeGreaterThan(20);
    for (const [campo, rotulo] of doWeb) expect(ROTULO_CAMPO[campo], campo).toBe(rotulo);
  });

  it('24: os títulos das etapas são os da tela', () => {
    const web = readFileSync(join(__dirname, '../../../../../web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts'), 'utf8');
    const bloco = /export const ETAPAS\b[^\n]*\[\n([\s\S]*?)\n\];/.exec(web)![1]!;
    const doWeb = Object.fromEntries([...bloco.matchAll(/\{ id: '(\w+)', titulo: '([^']*)'/g)].map((m) => [m[1]!, m[2]!]));
    // A etapa da empresa não tem campos da config.
    const { empresa, ...daConfig } = doWeb;
    expect(empresa).toEqual(expect.any(String));
    expect(daConfig).toEqual(TITULO_ETAPA);
  });

  it('etapa do objetivo: agente da esteira usa o título da esteira, igual à tela; fora dela, o genérico (João, 21/12)', () => {
    const web = readFileSync(join(__dirname, '../../../../../web/src/app/(app)/agentes/[id]/_editor/esteira.ts'), 'utf8');
    const mapa = (nome: string) => {
      const bloco = new RegExp(`const ${nome}\\b[^\\n]*\\{\\n([\\s\\S]*?)\\n\\};`).exec(web)![1]!;
      return [...bloco.matchAll(/^\s*'?([\w-]+)'?: '([^']*)'/gm)].map((m) => [m[1]!, m[2]!] as const);
    };
    const titulos = Object.fromEntries(mapa('TITULO_DO_OBJETIVO'));
    const daTela = mapa('TIPO_DO_OBJETIVO').map(([objetivo, tipo]) => [objetivo, titulos[tipo]!] as const);
    expect(daTela.length).toBeGreaterThanOrEqual(12);
    expect(new Set(daTela.map(([, titulo]) => titulo)).size).toBe(Object.keys(titulos).length);
    expect(Object.fromEntries(daTela)).toEqual(TITULO_OBJETIVO_ESTEIRA);

    const comObjetivos = (...ids: string[]) => contexto({ objetivos: ids.map((id) => ({ id, titulo: id, perguntas: PERGUNTAS })) });
    const titulo = (...ids: string[]) => resumo('objetivo', copia(), comObjetivos(...ids))!.titulo;
    for (const [id, esperado] of daTela) expect(titulo('outro', id), id).toBe(esperado);
    // Vale o primeiro objetivo da esteira na ordem do catálogo, qualquer que seja o escolhido.
    expect(titulo('qualificar', 'vender')).toBe('O que o seu SDR precisa conseguir?');
    expect(titulo('agendar', 'constructor')).toBe('O que o seu agente precisa conseguir?');
    expect(diferenca('objetivo', com('objetivo.id', 'outro'), com('objetivo.id', 'qualificar'), comObjetivos('outro', 'qualificar'))!.titulo).toBe('O que o seu SDR precisa conseguir?');
  });

  it('25: rótulos decididos', () => {
    expect(TITULO_ETAPA.respostas).toBe('Modelo de IA');
    expect(TITULO_ETAPA.horarios).toBe('Horário da equipe');
    expect(ROTULO_CAMPO['horarios.faixas']).toBe('Horário da equipe');
    expect(ROTULO_CAMPO['horarios.mensagemFora']).toBe('Orientação para fora do horário');
    expect(ROTULO_CAMPO['ia.esforco']).toBe('Nível de raciocínio');
    expect(mudar('ia.esforco', 'low', 'high')[0]).toMatchObject({ antes: { texto: 'Baixo' }, depois: { texto: 'Alto' } });
    expect(itemDoResumo(copia(), 'ia.provedorId')!.valor.texto).toBe('OpenAI');
  });
});

describe('9.4 base de conhecimento', () => {
  const base = (id: string, nome: string, numero: number) => ({ baseId: id, baseNome: nome, revisaoId: `${id}-r${numero}`, numero });

  it('26 a 28: troca de revisão é edição; base nova, adição; base que saiu, remoção', () => {
    expect(itens('conhecimento.bases', [base('a', 'Catálogo', 1), base('b', 'Trocas', 3)], [base('a', 'Catálogo', 2), base('c', 'Preços', 1)])).toEqual([
      ['editado', 'Catálogo: revisão 1 → revisão 2'],
      ['removido', 'Trocas, revisão 3'],
      ['adicionado', 'Preços, revisão 1'],
    ]);
    expect(itemDoResumo(com('conhecimento.bases', [base('a', 'Catálogo', 2)]), 'conhecimento.bases')!.valor).toMatchObject({ texto: '1 item', itens: ['Catálogo: revisão 2'] });
  });

  it('29: só a ordem dos vínculos ou o nome da base mudou: nenhuma mudança', () => {
    expect(mudar('conhecimento.bases', [base('a', 'A', 1), base('b', 'B', 1)], [base('b', 'B', 1), base('a', 'Nome novo', 1)])).toEqual([]);
  });
});

describe('resumo da versão', () => {
  it('39: traz todas as etapas visíveis, com os campos vazios como "Não informado"', () => {
    const etapas = resumoPorEtapa(com('identidade.encerramento', ''), contexto());
    expect(etapas.find((e) => e.etapa === 'quem')).toEqual({ etapa: 'quem', titulo: 'Quem é o agente', itens: [{ campo: 'identidade.nome', rotulo: 'Nome do agente', valor: { texto: 'Lia', bruto: 'Lia' }, editavel: true }] });
    expect(itemDoResumo(com('identidade.encerramento', ''), 'identidade.encerramento')!.valor.texto).toBe('Não informado');
    expect(itemDoResumo(copia(), 'horarios.faixas')!.valor).toEqual({ texto: 'Não informado', itens: [] });
  });
});

it('horário da equipe para quem só lê (CLIENTE_LEITOR): aparece, sem dizer que é editável', () => {
  const config = { horarios: { faixas: [{ dia: 1, inicio: '08:00', fim: '18:00' }], mensagemFora: '' } };
  const editavel = (somenteLeitura: boolean) => resumo('horarios', config, contexto({ somenteLeitura }))?.itens.map((i) => i.editavel);
  expect(editavel(true)).toEqual([false, false]);
  expect(editavel(false)).toEqual([true, true]);
});
