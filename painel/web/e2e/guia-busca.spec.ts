import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { buscarTarefas, conferirTarefas, dobrar, semMarcacao, trechosDaTarefa } from '../src/app/_guias/busca';
import { montarGuia } from '../src/app/_guias/guia';
import { TAREFAS_CLIENTE } from '../src/app/_guias/tarefas';
import { ETAPAS as ETAPAS_EDITOR, TEXTO_HABILIDADE_ACAO } from '../src/app/(app)/agentes/[id]/_editor/vocabulario';
import type { BlocoGuia, Tarefa } from '../src/app/_guias/tipos';
import { guiaDaUpp } from './ajudantes';

// GUI-1 (DEV-368): tipo Tarefa e busca pura do guia. Sem tela: o web nao tem outro executor de testes, entao estes testes de unidade
// rodam junto com a suite de navegador. As tarefas abaixo sao de TESTE, nao conteudo do guia. So os "dados do guia", no fim, pedem a API:
// o guia da Upp nao esta no codigo do painel.
// 21/12: a tarefa passou a ter blocos (texto, captura, passos, tabela, destaque, sumario), como no guia do Mateus.

const ETAPAS = ['empresa', 'identidade', 'tom', 'conhecimento'];

const passos = (titulo: string, lista: string[]): BlocoGuia => ({ tipo: 'passos', titulo, passos: lista });

const tarefa = (extra: Partial<Tarefa> & Pick<Tarefa, 'id' | 'titulo'>): Tarefa => ({
  capitulo: 'Agentes de IA / Teste',
  sinonimos: [],
  blocos: [passos('Como fazer', ['Abra o agente.', 'Vá para a etapa.', 'Confira o resultado.'])],
  etapa: 'tom',
  publico: 'cliente',
  irParaEtapa: 'tom',
  ...extra,
});

const TAREFAS: Tarefa[] = [
  tarefa({
    id: 'empresa',
    titulo: 'Como contar ao agente o que a empresa faz',
    etapa: 'empresa',
    irParaEtapa: 'empresa',
    sinonimos: ['setor'],
    blocos: [
      { tipo: 'texto', texto: 'Abra **Sobre a empresa** e confira os dados.' },
      { tipo: 'tabela', titulo: 'Onde registrar', colunas: ['Informação', 'Local'], linhas: [['Horário de funcionamento', 'Use **Informar horário**.']] },
    ],
  }),
  tarefa({
    id: 'nome',
    titulo: 'Como trocar o nome do agente',
    etapa: 'identidade',
    irParaEtapa: 'identidade',
    sinonimos: ['assinatura'],
    blocos: [passos('Como trocar', ['Abra o agente.', 'Vá para Identidade.', 'Escreva o nome no estilo que preferir.'])],
  }),
  tarefa({
    id: 'tom',
    titulo: 'Como mudar o tom do agente',
    sinonimos: ['jeito de falar', 'estilo'],
    etapasRelacionadas: ['identidade'],
    blocos: [
      { tipo: 'texto', texto: 'Em **Tom**, escolha como o agente fala.' },
      passos('Como mudar', ['Abra o agente.', 'Vá para a etapa de tom.', 'Escolha um dos tons.', 'Teste a conversa.']),
      { tipo: 'destaque', titulo: 'Confira a saudação', texto: 'O painel pode trocar a saudação padrão. Veja a [tarefa 2](nome).' },
    ],
  }),
  tarefa({
    id: 'documento',
    titulo: 'Como adicionar um documento',
    etapa: 'conhecimento',
    irParaEtapa: 'conhecimento',
    sinonimos: ['arquivo', 'PDF'],
    blocos: [
      { tipo: 'imagem', arquivo: 'base', descricao: 'Tela da base.', legenda: 'Use Mista para combinar arquivos.' },
      passos('Como enviar', ['Abra o agente.', 'Vá para Conhecimento.', 'Envie o arquivo e ajuste o estilo da leitura.']),
    ],
  }),
  tarefa({ id: 'perfil', titulo: 'Como mudar o estilo de um perfil', publico: 'upp', etapa: 'tom', sinonimos: ['catálogo'], blocos: [passos('Passos', ['Abra a Área da Upp.', 'Escolha o perfil.', 'Ajuste o tom padrão.'])] }),
];

const ids = (r: ReturnType<typeof buscarTarefas>) => r.map((x) => x.tarefa.id);
const buscar = (termo: string, extra: Partial<Parameters<typeof buscarTarefas>[1]> = {}) => buscarTarefas(TAREFAS, { termo, publico: 'cliente', ...extra });

test.describe('guia: busca por tarefa (funcao pura)', () => {
  test('acerto no titulo vem antes de sinonimo, e sinonimo antes do conteudo', () => {
    // "estilo": titulo de nenhuma tarefa do cliente; sinonimo de "tom"; passo de "nome" e de "documento".
    const r = buscar('estilo');
    expect(r.map((x) => [x.tarefa.id, x.nivel])).toEqual([['tom', 'sinonimo'], ['nome', 'conteudo'], ['documento', 'conteudo']]);
    expect(buscar('tom')[0]).toMatchObject({ tarefa: { id: 'tom' }, nivel: 'titulo', trecho: null });
    // "agente": titulo em tres tarefas e so conteudo em "documento": os titulos vem primeiro.
    expect(buscar('agente').map((x) => x.nivel)).toEqual(['titulo', 'titulo', 'titulo', 'conteudo']);
  });

  test('empate no mesmo nivel sai na ordem do guia (a do documento)', () => {
    expect(ids(buscar('agente'))).toEqual(['empresa', 'nome', 'tom', 'documento']);
    expect(ids(buscar('estilo')).slice(1)).toEqual(['nome', 'documento']);
  });

  test('ignora acento, caixa e a marcacao de negrito e link', () => {
    expect(ids(buscar('IDENTIDADE'))).toEqual(['nome']);
    expect(ids(buscar('vá PARA identidade'))).toEqual(['nome']);
    expect(ids(buscar('va para identidade'))).toEqual(['nome']);
    expect(ids(buscar('pdf'))).toEqual(['documento']);
    expect(ids(buscar('abra sobre a empresa'))).toEqual(['empresa']);
    expect(ids(buscar('veja a tarefa 2'))).toEqual(['tom']);
    expect(dobrar('  Formatação É  ')).toBe('  formatacao e  ');
    expect(semMarcacao('Use **Testar** e veja a [tarefa 12](integracao).')).toBe('Use Testar e veja a tarefa 12.');
  });

  test('leva ao trecho achado: bloco (b<n>) ou item dele (b<n>-i<m>: passo, linha da tabela)', () => {
    expect(buscar('escolha um dos tons')).toMatchObject([{ tarefa: { id: 'tom' }, nivel: 'conteudo', trecho: 'b1-i2' }]);
    expect(buscar('informar horario')).toMatchObject([{ tarefa: { id: 'empresa' }, trecho: 'b1-i0' }]);
    expect(buscar('trocar a saudacao')).toMatchObject([{ tarefa: { id: 'tom' }, trecho: 'b2' }]);
    expect(buscar('combinar arquivos')).toMatchObject([{ tarefa: { id: 'documento' }, trecho: 'b0' }]);
    expect(buscar('como enviar')).toMatchObject([{ tarefa: { id: 'documento' }, trecho: 'b1' }]);
    // "abra o agente": primeiro trecho em que aparece em cada tarefa.
    expect(buscar('abra o agente').map((x) => x.trecho)).toEqual(['b0-i0', 'b1-i0', 'b1-i0']);
    expect(buscar('arquivo')).toMatchObject([{ tarefa: { id: 'documento' }, nivel: 'sinonimo', trecho: null }]);
    expect(buscar('trocar o nome')).toMatchObject([{ nivel: 'titulo', trecho: null }]);
  });

  test('os trechos seguem a ordem da pagina e o texto sem marcacao', () => {
    const tom = TAREFAS.find((t) => t.id === 'tom')!;
    expect(trechosDaTarefa(tom).map((x) => x.id)).toEqual(['b0', 'b1', 'b1-i0', 'b1-i1', 'b1-i2', 'b1-i3', 'b2']);
    expect(trechosDaTarefa(tom)[0].texto).toBe('Em Tom, escolha como o agente fala.');
  });

  test('sem resultado devolve vazio', () => {
    expect(buscar('palavra que nao existe')).toEqual([]);
  });

  test('a frase que nao esta escrita no guia e procurada palavra por palavra', () => {
    expect(ids(buscar('quero alterar o tom'))[0]).toBe('tom');
    expect(ids(buscar('como faço para enviar documentos'))[0]).toBe('documento');
    // Palavra que esta em quase todas as tarefas ("agente") nao decide sozinha.
    expect(ids(buscar('o agente usa o arquivo'))[0]).toBe('documento');
    // Acerto so no conteudo leva ao trecho com mais palavras da pergunta.
    expect(buscar('onde uso combinar varios arquivos', { etapa: 'conhecimento' })[0]).toMatchObject({ tarefa: { id: 'documento' } });
    expect(buscar('horarios funcionamento')).toMatchObject([{ tarefa: { id: 'empresa' }, nivel: 'conteudo', trecho: 'b1-i0' }]);
    // Publico e etapa continuam valendo, e so palavras sem assunto nao acham nada.
    expect(ids(buscar('quero alterar o estilo do perfil'))).not.toContain('perfil');
    expect(buscar('enviar documentos novos', { etapa: 'tom' })).toEqual([]);
    expect(buscar('quero fazer isso')).toEqual([]);
  });

  test('sem termo devolve todas as tarefas do publico, na ordem do guia, sem nivel nem trecho', () => {
    for (const termo of ['', '   ']) {
      const r = buscar(termo);
      expect(ids(r)).toEqual(['empresa', 'nome', 'tom', 'documento']);
      expect(r.every((x) => x.nivel === null && x.trecho === null)).toBe(true);
    }
  });

  test('filtra por etapa (contando as relacionadas), com e sem termo', () => {
    expect(ids(buscar('', { etapa: 'identidade' }))).toEqual(['nome', 'tom']);
    expect(ids(buscar('', { etapa: 'tom' }))).toEqual(['tom']);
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
  test('tarefas validas passam (passos de 1 a 6, links e etapas que existem)', () => {
    expect(conferirTarefas(TAREFAS, ETAPAS)).toEqual([]);
    const seis = tarefa({ id: 'seis', titulo: 'Seis passos', blocos: [passos('Seis', ['1', '2', '3', '4', '5', '6'])] });
    const um = tarefa({ id: 'um', titulo: 'Um passo', blocos: [passos('Um', ['1'])] });
    const geral = tarefa({ id: 'geral', titulo: 'Sem etapa', etapa: undefined, irParaEtapa: undefined });
    expect(conferirTarefas([seis, um, geral], ETAPAS)).toEqual([]);
  });

  test('aponta, por tarefa, o que esta errado', () => {
    const ruins: Tarefa[] = [
      tarefa({ id: 'vazia', titulo: 'Sem blocos', blocos: [] }),
      tarefa({ id: 'poucos', titulo: 'Zero passos', blocos: [passos('Nada', [])] }),
      tarefa({ id: 'muitos', titulo: 'Sete passos', blocos: [passos('Sete', ['1', '2', '3', '4', '5', '6', '7'])] }),
      tarefa({ id: 'destaque', titulo: 'Destaque longo', blocos: [{ tipo: 'destaque', titulo: 'Sete', passos: ['1', '2', '3', '4', '5', '6', '7'] }] }),
      tarefa({ id: 'tabela', titulo: 'Tabela vazia', blocos: [{ tipo: 'tabela', colunas: ['A', 'B'], linhas: [] }] }),
      tarefa({ id: 'sumario', titulo: 'Sumario errado', blocos: [{ tipo: 'sumario', titulo: 'S', colunas: ['A', 'B'], itens: [{ quero: 'X', onde: 'Y', tarefa: 'perfil' }] }] }),
      tarefa({ id: 'link', titulo: 'Link errado', blocos: [{ tipo: 'texto', texto: 'Veja a [tarefa 9](nao-existe).' }] }),
      tarefa({ id: 'imagem', titulo: 'Captura errada', blocos: [{ tipo: 'imagem', arquivo: 'sumiu', descricao: 'x' }] }),
      tarefa({ id: 'etapa', titulo: 'Etapa errada', etapa: 'horarios' }),
      tarefa({ id: 'relacionada', titulo: 'Relacionada errada', etapasRelacionadas: ['horarios'] }),
      tarefa({ id: 'destino', titulo: 'Destino errado', irParaEtapa: 'publicar' }),
      tarefa({ id: 'publico', titulo: 'Publico errado', publico: 'todos' as never }),
      tarefa({ id: 'publico', titulo: 'Id repetido' }),
    ];
    // "perfil" (sumario) e da Upp: nao vale como destino de uma tarefa do cliente.
    expect(conferirTarefas([...ruins, ...TAREFAS.filter((t) => t.publico === 'upp')], ETAPAS, ['base'])).toEqual([
      { id: 'vazia', campo: 'blocos' },
      { id: 'poucos', campo: 'passos' },
      { id: 'muitos', campo: 'passos' },
      { id: 'destaque', campo: 'passos' },
      { id: 'tabela', campo: 'tabela' },
      { id: 'sumario', campo: 'sumario' },
      { id: 'link', campo: 'link' },
      { id: 'imagem', campo: 'imagem' },
      { id: 'etapa', campo: 'etapa' },
      { id: 'relacionada', campo: 'etapa' },
      { id: 'destino', campo: 'irParaEtapa' },
      { id: 'publico', campo: 'publico' },
      { id: 'publico', campo: 'id' },
    ]);
  });
});

// GUI-2 (DEV-368): regras da tela do guia, puras (o que a lista mostra, com e sem filtro da etapa e sem resultado).
test.describe('guia: o que a tela mostra (funcao pura)', () => {
  const montar = (extra: Partial<Parameters<typeof montarGuia>[1]> = {}) => montarGuia(TAREFAS, { termo: '', publico: 'cliente', ...extra });
  const idsLista = (g: ReturnType<typeof montarGuia>) => g.lista.map((x) => x.tarefa.id);

  test('fora do editor (sem etapa atual): todas as tarefas do publico, sem filtro nem "ver todas"', () => {
    const g = montar();
    expect(idsLista(g)).toEqual(['empresa', 'nome', 'tom', 'documento']);
    expect(g).toMatchObject({ filtrandoEtapa: false, nadaEncontrado: false, vazio: false });
  });

  test('aberto no editor: filtrado pela etapa atual (e relacionadas), com "ver todas" para tirar o filtro', () => {
    const g = montar({ etapaAtual: 'tom' });
    expect(idsLista(g)).toEqual(['tom']);
    expect(g.filtrandoEtapa).toBe(true);
    expect(idsLista(montar({ etapaAtual: 'identidade' }))).toEqual(['nome', 'tom']);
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
    expect(g.lista.every((x) => x.nivel === null && x.trecho === null)).toBe(true);
    const naEtapa = montar({ termo: 'documento', etapaAtual: 'tom' });
    expect(naEtapa.nadaEncontrado).toBe(true);
    expect(idsLista(naEtapa)).toEqual(['tom']);
    expect(montar({ termo: '   ' }).nadaEncontrado).toBe(false);
  });

  test('com busca, a lista leva ao trecho achado', () => {
    const g = montar({ termo: 'escolha um dos tons' });
    expect(g.nadaEncontrado).toBe(false);
    expect(g.lista).toMatchObject([{ tarefa: { id: 'tom' }, nivel: 'conteudo', trecho: 'b1-i2' }]);
  });

  test('publico sem nenhuma tarefa: vazio (e nunca recebe as do outro publico)', () => {
    const soCliente = TAREFAS.filter((t) => t.publico === 'cliente');
    expect(montarGuia(soCliente, { termo: '', publico: 'upp' })).toMatchObject({ vazio: true, nadaEncontrado: false, lista: [] });
    expect(montarGuia(soCliente, { termo: 'tom', publico: 'upp' })).toMatchObject({ vazio: true, nadaEncontrado: false, lista: [] });
  });
});

test.describe('guia: dados do guia (guia funcional do Mateus, 21/12)', () => {
  const idsEtapas = ETAPAS_EDITOR.map((e) => e.id);
  const pastaImagens = join(__dirname, '..', 'src', 'app', '_guias', 'imagens');
  const capturas = readdirSync(pastaImagens).filter((f) => f.endsWith('.jpg')).map((f) => f.replace(/\.jpg$/, ''));
  let TAREFAS_UPP: readonly Tarefa[];
  test.beforeAll(async () => {
    TAREFAS_UPP = (await guiaDaUpp()).tarefas;
  });

  test('as tarefas do cliente e da Upp passam na conferencia, com as etapas do editor e as capturas da pasta', () => {
    expect(conferirTarefas(TAREFAS_CLIENTE, idsEtapas, capturas)).toEqual([]);
    expect(conferirTarefas(TAREFAS_UPP, idsEtapas, capturas)).toEqual([]);
  });

  test('cada lista tem so o seu publico e ids unicos', () => {
    expect(TAREFAS_CLIENTE.every((t) => t.publico === 'cliente')).toBe(true);
    expect(TAREFAS_UPP.every((t) => t.publico === 'upp')).toBe(true);
    const todas = [...TAREFAS_CLIENTE, ...TAREFAS_UPP];
    expect(new Set(todas.map((t) => t.id)).size).toBe(todas.length);
  });

  test('o cliente tem as 12 tarefas do documento, na ordem dele, e a do horario da equipe depois da transferencia', () => {
    expect(TAREFAS_CLIENTE.map((t) => t.titulo)).toEqual([
      'O que você precisa fazer?',
      'Como localizar e editar o agente certo',
      'Como escolher o perfil e criar um agente',
      'Como definir o objetivo do atendimento',
      'Como ajustar a apresentação e a linguagem',
      'Como atualizar produtos, contatos e horários',
      'Como orientar uma transferência para a equipe',
      'Como definir o horário da equipe',
      'Como criar uma base e inserir conteúdo',
      'Como vincular a base e resolver pendências',
      'Como escolher o modelo e conferir o rascunho',
      'Como publicar e recuperar uma versão',
      'Por que o agente não responde no Uppchannel?',
    ]);
  });

  test('o guia do cliente nao recebe nenhuma tarefa da Upp, nem o da Upp uma do cliente: nem na lista, nem no editor, nem pela busca', () => {
    // Mesmo se as duas listas chegarem juntas a tela por engano, o publico separa.
    const juntas = [...TAREFAS_CLIENTE, ...TAREFAS_UPP];
    for (const [publico, minhas, outras] of [['cliente', TAREFAS_CLIENTE, TAREFAS_UPP], ['upp', TAREFAS_UPP, TAREFAS_CLIENTE]] as const) {
      expect(montarGuia(juntas, { termo: '', publico }).lista.map((r) => r.tarefa.id)).toEqual(minhas.map((t) => t.id));
      // Toda palavra do outro guia (titulo, sinonimo, conteudo), uma a uma e a frase inteira.
      const frases = outras.flatMap((t) => [t.titulo, ...t.sinonimos, ...trechosDaTarefa(t).map((x) => x.texto)]);
      const termos = new Set(frases.flatMap((x) => [x, ...x.split(/[^\p{L}\p{N}]+/u)]).filter((x) => x.length > 2));
      expect(termos.size).toBeGreaterThan(300);
      for (const termo of termos) {
        expect(buscarTarefas(juntas, { termo, publico }).every((r) => r.tarefa.publico === publico), termo).toBe(true);
        for (const etapaAtual of [undefined, ...idsEtapas]) {
          expect(montarGuia(juntas, { termo, publico, etapaAtual }).lista.every((r) => r.tarefa.publico === publico), termo).toBe(true);
        }
      }
    }
  });

  test('guia da Upp: 26 tarefas gerais, um bloco de 3 a 6 passos, sinonimos que nao repetem o titulo, sem chave de exemplo', () => {
    expect(TAREFAS_UPP).toHaveLength(26);
    for (const t of TAREFAS_UPP) {
      expect(t.id).toMatch(/^upp-/);
      expect([t.etapa, t.etapasRelacionadas, t.irParaEtapa], t.id).toEqual([undefined, undefined, undefined]);
      expect(t.blocos.map((b) => b.tipo), t.id).toEqual(['passos']);
      const lista = t.blocos.flatMap((b) => (b.tipo === 'passos' ? b.passos : []));
      expect(lista.length, t.id).toBeGreaterThanOrEqual(3);
      expect(lista.length, t.id).toBeLessThanOrEqual(6);
      expect(t.titulo.trim().endsWith('?'), t.id).toBe(true);
      expect(t.sinonimos.length, t.id).toBeGreaterThanOrEqual(3);
      for (const s of t.sinonimos) expect(dobrar(t.titulo).includes(dobrar(s)), `${t.id}: "${s}" ja esta no titulo`).toBe(false);
      expect(lista.join(' '), t.id).not.toMatch(/sk-[A-Za-z0-9]/);
    }
  });

  test('o sumario cobre todas as outras tarefas, e os "tarefa N" do texto batem com a ordem', () => {
    const sumario = TAREFAS_CLIENTE[0].blocos.find((b) => b.tipo === 'sumario');
    expect(sumario?.tipo === 'sumario' && sumario.itens.map((x) => x.tarefa)).toEqual(TAREFAS_CLIENTE.slice(1).map((t) => t.id));
    const texto = JSON.stringify(TAREFAS_CLIENTE);
    for (const m of texto.matchAll(/\[tarefa (\d+)\]\(([a-z0-9-]+)\)/g)) {
      expect(TAREFAS_CLIENTE.findIndex((t) => t.id === m[2]) + 1, m[0]).toBe(Number(m[1]));
    }
  });

  test('todas as capturas da pasta sao usadas e entram no mapa de imagens', () => {
    const usadas = TAREFAS_CLIENTE.flatMap((t) => t.blocos).flatMap((b) => (b.tipo === 'imagem' ? [b.arquivo] : []));
    expect([...usadas].sort()).toEqual([...capturas].sort());
    const mapa = readFileSync(join(pastaImagens, '..', 'imagens.ts'), 'utf8');
    for (const c of capturas) expect(mapa, c).toContain(`'${c}':`);
  });

  test('nada de "Atendimento geral" (modelo em rascunho desde a 0008); a grafia do Uppchannel e conferida em rotas-cortadas.spec.ts', () => {
    const texto = JSON.stringify(TAREFAS_CLIENTE);
    expect(texto).not.toContain('Atendimento geral');
  });

  // E8.1 e E4.6 (João, 22/12): o guia segue as telas novas e usa as palavras de quem não é técnico.
  test('horario da equipe tem tarefa propria, "Habilidades" e a etapa do editor, e o nome tecnico so aparece entre parenteses', () => {
    const horario = TAREFAS_CLIENTE.find((t) => t.id === 'horario-equipe')!;
    expect([horario.etapa, horario.irParaEtapa]).toEqual(['horarios', 'horarios']);
    const passos = trechosDaTarefa(horario).map((t) => semMarcacao(t.texto)).join('\n');
    for (const botao of ['Copiar para outros dias', 'Usar o texto sugerido', 'Adicionar faixa']) expect(passos).toContain(botao);
    const texto = TAREFAS_CLIENTE.flatMap((t) => trechosDaTarefa(t)).map((t) => semMarcacao(t.texto)).join('\n');
    expect(texto).not.toMatch(/menu lateral, abra Habilidades/i);
    expect(texto.replace(/\((webhook|token)\)/g, '')).not.toMatch(/webhook|token/i);
    for (const daTela of ['Ligar ao Uppchannel', 'Falta ligar ao Uppchannel', 'pronto para receber mensagens', 'Ver o que mudou', 'Não publicado']) expect(texto).toContain(daTela);
    for (const termo of ['webhook', 'token']) expect(buscarTarefas(TAREFAS_CLIENTE, { termo, publico: 'cliente' }).map((r) => r.tarefa.id), termo).toContain('integracao');
  });

  // Correções de 22/12: o que o texto do Mateus dizia diferente da tela (João liberou em 21/12).
  test('os nomes citados sao os da tela: habilidades do CRM, horario da equipe, revisao ao publicar', () => {
    const texto = TAREFAS_CLIENTE.flatMap((t) => trechosDaTarefa(t)).map((t) => semMarcacao(t.texto)).join('\n');
    for (const chave of ['criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card']) expect(texto).toContain(TEXTO_HABILIDADE_ACAO[chave]!.nome);
    expect(texto).toContain(ETAPAS_EDITOR.find((e) => e.id === 'horarios')!.titulo);
    for (const daTela of ['Revise antes de publicar', 'Nota da publicação', 'selo Recomendado', 'cards obrigatórios']) expect(texto).toContain(daTela);
    for (const velho of ['Trabalhar no CRM', 'O painel recomenda Equilibrada', 'cartões obrigatórios']) expect(texto).not.toContain(velho);
  });
});

// Perguntas do jeito que o cliente escreve (revisao da E8.1, 22/12): 16 delas nao achavam nada quando a busca so comparava a frase inteira.
// A tarefa esperada precisa estar entre as tres primeiras.
const PERGUNTAS: Array<[string, string]> = [
  ['tom', 'identidade-tom'],
  ['mudar o tom', 'identidade-tom'],
  ['como mudar o tom', 'identidade-tom'],
  ['documento', 'criar-base'],
  ['adicionar um documento', 'criar-base'],
  ['como adicionar um documento', 'criar-base'],
  ['subir uma planilha', 'criar-base'],
  ['pdf', 'criar-base'],
  ['trocar o nome do agente', 'criar-agente'],
  ['agente não responde', 'integracao'],
  ['agente não está respondendo', 'integracao'],
  ['ligar o whatsapp', 'integracao'],
  ['token', 'integracao'],
  ['transferir', 'regras-transferencia'],
  ['transferir para humano', 'regras-transferencia'],
  ['quero que ele passe para um atendente', 'regras-transferencia'],
  ['voltar versão', 'publicar-versao'],
  ['voltar versão anterior', 'publicar-versao'],
  ['publicar', 'publicar-versao'],
  ['apagar agente', 'localizar-agente'],
  ['parar o agente', 'localizar-agente'],
  ['preço dos produtos', 'dados-empresa'],
  ['cnpj', 'dados-empresa'],
  ['mudar saudação', 'identidade-tom'],
  ['mensagem de boas vindas', 'identidade-tom'],
  ['testar', 'modelo-teste'],
  ['mudar o modelo', 'modelo-teste'],
  ['quanto custa a ia', 'modelo-teste'],
];

test.describe('guia do cliente: perguntas como o cliente escreve', () => {
  for (const [pergunta, esperada] of PERGUNTAS) {
    test(`"${pergunta}" leva a ${esperada}`, () => {
      const r = buscarTarefas(TAREFAS_CLIENTE, { termo: pergunta, publico: 'cliente' });
      expect(ids(r).slice(0, 3)).toContain(esperada);
    });
  }

  test('horário: alguma tarefa responde, com qualquer das duas formas de perguntar', () => {
    for (const termo of ['mudar horário', 'horário da equipe']) expect(buscarTarefas(TAREFAS_CLIENTE, { termo, publico: 'cliente' }).length).toBeGreaterThan(0);
  });

  test('assunto que não está no guia continua sem resultado', () => {
    expect(buscarTarefas(TAREFAS_CLIENTE, { termo: 'receita de bolo', publico: 'cliente' })).toEqual([]);
  });
});
