import { expect, test } from '@playwright/test';
import { buscarTarefas, conferirTarefas, dobrar } from '../src/app/_guias/busca';
import type { Tarefa } from '../src/app/_guias/tipos';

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
