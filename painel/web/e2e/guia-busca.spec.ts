import { expect, test } from '@playwright/test';
import { buscarTarefas, conferirTarefas, dobrar } from '../src/app/_guias/busca';
import { montarGuia } from '../src/app/_guias/guia';
import { TAREFAS_CLIENTE, TAREFAS_UPP } from '../src/app/_guias/tarefas';
import { ETAPAS as ETAPAS_EDITOR } from '../src/app/(app)/agentes/[id]/_editor/vocabulario';
import { ETAPA_GERAL, type Tarefa } from '../src/app/_guias/tipos';

// GUI-1 (DEV-368): tipo Tarefa e busca pura do guia. Sem tela e sem servidor: o web nao tem outro executor de testes,
// entao estes testes de unidade rodam junto com a suite de navegador. As tarefas abaixo sao de TESTE, nao conteudo do guia.

const ETAPAS = ['empresa', 'identidade', 'tom', 'conhecimento'];

const tarefa = (extra: Partial<Tarefa> & Pick<Tarefa, 'id' | 'titulo'>): Tarefa => ({
  sinonimos: [],
  passos: ['Abra o agente.', 'Vá para a etapa.', 'Confira o resultado.'],
  etapa: 'tom',
  publico: 'cliente',
  irParaEtapa: 'tom',
  ...extra,
});

const TAREFAS: Tarefa[] = [
  tarefa({ id: 'documento', titulo: 'Como adicionar um documento?', etapa: 'conhecimento', irParaEtapa: 'conhecimento', sinonimos: ['arquivo', 'PDF'], passos: ['Abra o agente.', 'Vá para Conhecimento.', 'Envie o arquivo e ajuste o estilo da leitura.'] }),
  tarefa({ id: 'tom', titulo: 'Como mudar o tom do agente?', sinonimos: ['jeito de falar', 'estilo'], passos: ['Abra o agente.', 'Vá para a etapa de tom.', 'Escolha um dos tons.', 'Teste a conversa.'] }),
  tarefa({ id: 'nome', titulo: 'Como trocar o nome do agente?', etapa: 'identidade', irParaEtapa: 'identidade', sinonimos: ['assinatura'], passos: ['Abra o agente.', 'Vá para Identidade.', 'Escreva o nome no estilo que preferir.'] }),
  tarefa({ id: 'empresa', titulo: 'Como contar ao agente o que a empresa faz?', etapa: 'empresa', irParaEtapa: 'empresa', sinonimos: ['setor'], passos: ['Abra o agente.', 'Vá para Sobre a empresa.', 'Preencha os campos.'] }),
  tarefa({ id: 'perfil', titulo: 'Como mudar o estilo de um perfil?', publico: 'upp', etapa: 'tom', sinonimos: ['catálogo'], passos: ['Abra a Área da Upp.', 'Escolha o perfil.', 'Ajuste o tom padrão.'] }),
];

const ids = (r: ReturnType<typeof buscarTarefas>) => r.map((x) => x.tarefa.id);
const buscar = (termo: string, extra: Partial<Parameters<typeof buscarTarefas>[1]> = {}) => buscarTarefas(TAREFAS, { termo, publico: 'cliente', ordemEtapas: ETAPAS, ...extra });

test.describe('guia: busca por tarefa (funcao pura)', () => {
  test('acerto no titulo vem antes de sinonimo, e sinonimo antes de passo', () => {
    // "estilo": titulo de nenhuma tarefa do cliente; sinonimo de "tom"; passo de "documento" e de "nome".
    const r = buscar('estilo');
    expect(r.map((x) => [x.tarefa.id, x.nivel])).toEqual([['tom', 'sinonimo'], ['nome', 'passo'], ['documento', 'passo']]);
    // "tom": titulo de "tom" vem antes do passo de qualquer outra.
    expect(buscar('tom')[0]).toMatchObject({ tarefa: { id: 'tom' }, nivel: 'titulo', passo: null });
    // "agente": titulo em tres tarefas e so passo em "documento": os titulos vem primeiro.
    expect(buscar('agente').map((x) => x.nivel)).toEqual(['titulo', 'titulo', 'titulo', 'passo']);
  });

  test('empate no mesmo nivel sai na ordem do fluxo (ordem das etapas), nao na ordem do arquivo', () => {
    expect(ids(buscar('agente'))).toEqual(['empresa', 'nome', 'tom', 'documento']);
    expect(ids(buscar('estilo')).slice(1)).toEqual(['nome', 'documento']);
  });

  test('ignora acento e caixa, no termo e no texto', () => {
    expect(ids(buscar('IDENTIDADE'))).toEqual(['nome']);
    expect(ids(buscar('vá PARA identidade'))).toEqual(['nome']);
    expect(ids(buscar('va para identidade'))).toEqual(['nome']);
    expect(ids(buscar('pdf'))).toEqual(['documento']);
    expect(dobrar('  Formatação É  ')).toBe('  formatacao e  ');
  });

  test('devolve o indice do passo achado (o primeiro); em titulo e sinonimo, nenhum passo', () => {
    expect(buscar('escolha um dos tons')).toMatchObject([{ tarefa: { id: 'tom' }, nivel: 'passo', passo: 2 }]);
    // "abra o agente" esta no passo 0 de todas as tarefas do cliente.
    expect(buscar('abra o agente').map((x) => x.passo)).toEqual([0, 0, 0, 0]);
    expect(buscar('arquivo')).toMatchObject([{ tarefa: { id: 'documento' }, nivel: 'sinonimo', passo: null }]);
    expect(buscar('trocar o nome')).toMatchObject([{ nivel: 'titulo', passo: null }]);
  });

  test('sem resultado devolve vazio', () => {
    expect(buscar('palavra que nao existe')).toEqual([]);
  });

  test('sem termo devolve todas as tarefas do publico, na ordem do fluxo, sem nivel nem passo', () => {
    for (const termo of ['', '   ']) {
      const r = buscar(termo);
      expect(ids(r)).toEqual(['empresa', 'nome', 'tom', 'documento']);
      expect(r.every((x) => x.nivel === null && x.passo === null)).toBe(true);
    }
  });

  test('filtra por etapa, com e sem termo', () => {
    expect(ids(buscar('', { etapa: 'identidade' }))).toEqual(['nome']);
    expect(ids(buscar('agente', { etapa: 'tom' }))).toEqual(['tom']);
    expect(buscar('documento', { etapa: 'tom' })).toEqual([]);
    expect(buscar('', { etapa: 'etapa-que-nao-existe' })).toEqual([]);
  });

  test('a busca de um publico nunca devolve tarefa do outro', () => {
    expect(ids(buscar('estilo'))).not.toContain('perfil');
    expect(ids(buscar('catalogo'))).toEqual([]);
    expect(ids(buscar(''))).not.toContain('perfil');
    expect(ids(buscar('estilo', { publico: 'upp' }))).toEqual(['perfil']);
    expect(ids(buscar('', { publico: 'upp' }))).toEqual(['perfil']);
    expect(buscar('documento', { publico: 'upp' })).toEqual([]);
    expect(ids(buscar('', { publico: 'upp', etapa: 'tom' }))).toEqual(['perfil']);
  });

  test('nao altera a lista recebida', () => {
    const copia = JSON.stringify(TAREFAS);
    buscar('agente');
    buscar('');
    expect(JSON.stringify(TAREFAS)).toBe(copia);
  });
});

test.describe('guia: conferencia dos dados (funcao pura)', () => {
  test('tarefas com 3 a 6 passos, etapa que existe e publico valido passam', () => {
    expect(conferirTarefas(TAREFAS, ETAPAS)).toEqual([]);
    const seis = tarefa({ id: 'seis', titulo: 'Seis passos?', passos: ['1', '2', '3', '4', '5', '6'] });
    expect(conferirTarefas([seis], ETAPAS)).toEqual([]);
  });

  test('etapa "geral" vale so para o guia da Upp: no cliente, continua sendo etapa que nao existe', () => {
    const geral = (publico: Tarefa['publico']) => tarefa({ id: `geral-${publico}`, titulo: 'Tarefa geral?', publico, etapa: ETAPA_GERAL, irParaEtapa: ETAPA_GERAL });
    expect(conferirTarefas([geral('upp')], ETAPAS)).toEqual([]);
    expect(conferirTarefas([geral('cliente')], ETAPAS)).toEqual([
      { id: 'geral-cliente', campo: 'etapa' },
      { id: 'geral-cliente', campo: 'irParaEtapa' },
    ]);
    // Outra etapa inventada continua recusada tambem na Upp.
    expect(conferirTarefas([{ ...geral('upp'), etapa: 'implantacao' }], ETAPAS)).toEqual([{ id: 'geral-upp', campo: 'etapa' }]);
    expect(ETAPAS_EDITOR.map((e) => e.id as string)).not.toContain(ETAPA_GERAL);
  });

  test('aponta, por tarefa, passos fora de 3 a 6, etapa que nao existe e publico invalido', () => {
    const ruins: Tarefa[] = [
      tarefa({ id: 'poucos', titulo: 'Dois passos?', passos: ['1', '2'] }),
      tarefa({ id: 'muitos', titulo: 'Sete passos?', passos: ['1', '2', '3', '4', '5', '6', '7'] }),
      tarefa({ id: 'etapa', titulo: 'Etapa errada?', etapa: 'horarios' }),
      tarefa({ id: 'destino', titulo: 'Destino errado?', irParaEtapa: 'publicar' }),
      tarefa({ id: 'publico', titulo: 'Publico errado?', publico: 'todos' as never }),
    ];
    expect(conferirTarefas(ruins, ETAPAS)).toEqual([
      { id: 'poucos', campo: 'passos' },
      { id: 'muitos', campo: 'passos' },
      { id: 'etapa', campo: 'etapa' },
      { id: 'destino', campo: 'irParaEtapa' },
      { id: 'publico', campo: 'publico' },
    ]);
  });
});

// GUI-2 (DEV-368): regras da tela do guia, puras (o que a lista mostra, com e sem filtro da etapa e sem resultado).
test.describe('guia: o que a tela mostra (funcao pura)', () => {
  const montar = (extra: Partial<Parameters<typeof montarGuia>[1]> = {}) => montarGuia(TAREFAS, { termo: '', publico: 'cliente', ordemEtapas: ETAPAS, ...extra });
  const idsLista = (g: ReturnType<typeof montarGuia>) => g.lista.map((x) => x.tarefa.id);

  test('fora do editor (sem etapa atual): todas as tarefas do publico, sem filtro nem "ver todas"', () => {
    const g = montar();
    expect(idsLista(g)).toEqual(['empresa', 'nome', 'tom', 'documento']);
    expect(g).toMatchObject({ filtrandoEtapa: false, nadaEncontrado: false, vazio: false });
  });

  test('aberto no editor: filtrado pela etapa atual, com "ver todas" para tirar o filtro', () => {
    const g = montar({ etapaAtual: 'tom' });
    expect(idsLista(g)).toEqual(['tom']);
    expect(g.filtrandoEtapa).toBe(true);
    const todas = montar({ etapaAtual: 'tom', verTodas: true });
    expect(idsLista(todas)).toEqual(['empresa', 'nome', 'tom', 'documento']);
    expect(todas.filtrandoEtapa).toBe(false);
  });

  test('etapa atual sem tarefas no guia: abre com todas, sem filtro', () => {
    const g = montar({ etapaAtual: 'regras' });
    expect(idsLista(g)).toEqual(['empresa', 'nome', 'tom', 'documento']);
    expect(g.filtrandoEtapa).toBe(false);
  });

  test('busca dentro do filtro da etapa, e com "ver todas" busca em tudo', () => {
    expect(idsLista(montar({ etapaAtual: 'tom', termo: 'agente' }))).toEqual(['tom']);
    expect(idsLista(montar({ etapaAtual: 'tom', termo: 'agente', verTodas: true }))).toEqual(['empresa', 'nome', 'tom', 'documento']);
  });

  test('nada encontrado: avisa e mostra a lista de tarefas (a do filtro atual), em vez de tela vazia', () => {
    const g = montar({ termo: 'palavra que nao existe' });
    expect(g.nadaEncontrado).toBe(true);
    expect(idsLista(g)).toEqual(['empresa', 'nome', 'tom', 'documento']);
    expect(g.lista.every((x) => x.nivel === null && x.passo === null)).toBe(true);
    const naEtapa = montar({ termo: 'documento', etapaAtual: 'tom' });
    expect(naEtapa.nadaEncontrado).toBe(true);
    expect(idsLista(naEtapa)).toEqual(['tom']);
    expect(montar({ termo: '   ' }).nadaEncontrado).toBe(false);
  });

  test('com busca, a lista leva ao passo achado', () => {
    const g = montar({ termo: 'escolha um dos tons' });
    expect(g.nadaEncontrado).toBe(false);
    expect(g.lista).toMatchObject([{ tarefa: { id: 'tom' }, nivel: 'passo', passo: 2 }]);
  });

  test('publico sem nenhuma tarefa: vazio (e nunca recebe as do outro publico)', () => {
    const soCliente = TAREFAS.filter((t) => t.publico === 'cliente');
    const g = montarGuia(soCliente, { termo: '', publico: 'upp', ordemEtapas: ETAPAS });
    expect(g).toMatchObject({ vazio: true, nadaEncontrado: false, lista: [] });
    expect(montarGuia(soCliente, { termo: 'tom', publico: 'upp', ordemEtapas: ETAPAS })).toMatchObject({ vazio: true, nadaEncontrado: false, lista: [] });
  });
});

test.describe('guia: dados do guia (GUI-2, exemplos da formato-guia ate o GUI-3)', () => {
  const idsEtapas = ETAPAS_EDITOR.map((e) => e.id);

  test('as tarefas do cliente e da Upp passam na conferencia, com as etapas do editor', () => {
    expect(conferirTarefas(TAREFAS_CLIENTE, idsEtapas)).toEqual([]);
    expect(conferirTarefas(TAREFAS_UPP, idsEtapas)).toEqual([]);
  });

  test('cada lista tem so o seu publico, ids unicos e titulo em pergunta', () => {
    expect(TAREFAS_CLIENTE.every((t) => t.publico === 'cliente')).toBe(true);
    expect(TAREFAS_UPP.every((t) => t.publico === 'upp')).toBe(true);
    const todas = [...TAREFAS_CLIENTE, ...TAREFAS_UPP];
    expect(new Set(todas.map((t) => t.id)).size).toBe(todas.length);
    expect(todas.every((t) => t.titulo.trim().endsWith('?'))).toBe(true);
  });

  test('o guia do cliente nao recebe nenhuma tarefa da Upp: nem na lista, nem no editor, nem pela busca', () => {
    // Mesmo se as duas listas chegarem juntas a tela por engano, o publico separa.
    const juntas = [...TAREFAS_CLIENTE, ...TAREFAS_UPP];
    const doCliente = TAREFAS_CLIENTE.map((t) => t.id).sort();
    expect(montarGuia(juntas, { termo: '', publico: 'cliente', ordemEtapas: idsEtapas }).lista.map((r) => r.tarefa.id).sort()).toEqual(doCliente);
    // Toda palavra do guia da Upp (titulo, sinonimo, passo), uma a uma e a frase inteira.
    const termos = new Set(TAREFAS_UPP.flatMap((t) => [t.titulo, ...t.sinonimos, ...t.passos]).flatMap((x) => [x, ...x.split(/[^\p{L}\p{N}]+/u)]).filter((x) => x.length > 2));
    expect(termos.size).toBeGreaterThan(300);
    for (const termo of termos) {
      expect(buscarTarefas(juntas, { termo, publico: 'cliente', ordemEtapas: idsEtapas }).every((r) => r.tarefa.publico === 'cliente'), termo).toBe(true);
      for (const etapaAtual of [undefined, ...idsEtapas]) {
        expect(montarGuia(juntas, { termo, publico: 'cliente', ordemEtapas: idsEtapas, etapaAtual }).lista.every((r) => r.tarefa.publico === 'cliente'), termo).toBe(true);
      }
    }
  });

  test('guia da Upp: ids com prefixo, sinonimos que nao repetem o titulo, sem chave nem token de exemplo', () => {
    expect(TAREFAS_UPP).toHaveLength(19);
    for (const t of TAREFAS_UPP) {
      expect(t.id).toMatch(/^upp-/);
      expect(t.sinonimos.length, t.id).toBeGreaterThanOrEqual(3);
      for (const s of t.sinonimos) expect(dobrar(t.titulo).includes(dobrar(s)), `${t.id}: "${s}" ja esta no titulo`).toBe(false);
      expect(t.passos.join(' '), t.id).not.toMatch(/sk-[A-Za-z0-9]/);
    }
  });

  test('ate o GUI-3, o cliente tem so os 2 exemplos da formato-guia (secao 6)', () => {
    expect(TAREFAS_CLIENTE.map((t) => t.titulo)).toEqual(['Como mudar o tom do agente?', 'Como adicionar um documento à base de conhecimento?']);
  });
});
