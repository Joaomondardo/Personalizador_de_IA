// A lista de "Quem pode conversar com o Gestor?" tem telefones: serve só para a conferência do gateway (GA-1) e não vai às instruções
// (João, 21/12/2026). Roda sobre os modelos reais do seed.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PerguntaObjetivo } from '../../perfis/domain/catalogo';
import { compilarPrompt, identidadeDeComportamento, respostasDoObjetivo, respostasParaIdentidade } from '../domain/services/prompt-compiler';
import { configDeTeste, entradaDeTeste } from './fixtures';

type Resposta = string | boolean | string[];
type Formato = 'id' | 'texto';
interface Modelo { chave: string; funcao: string; objetivos?: Array<{ id: string; titulo: string; descricao: string; perguntas?: PerguntaObjetivo[] }> }

const GESTORES = ['catalogo-gestor', 'catalogo-gestor-relatorios'];
const LISTA = 'Dona: (48) 99876-1234; +55 11 3456-7890\nGerente 47 98765-4321';
const PEDACOS = ['99876', '998761234', '34567890', '987654321', 'Dona', 'Gerente 47'];

let modelos: Modelo[] = [];
beforeAll(async () => {
  const seed = await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href);
  modelos = seed.perfisDeProducao();
});

/** Uma resposta para cada pergunta; as de opção no formato pedido: o id (hoje) ou o texto (antes da migração 0010). */
function responder(perguntas: PerguntaObjetivo[], formato: Formato): Record<string, Resposta> {
  return Object.fromEntries(
    perguntas.map((p): [string, Resposta] => {
      const opcao = p.opcoes?.[0]?.[formato] ?? '';
      if (p.id === 'quem-pode') return [p.id, LISTA];
      if (p.tipo === 'sim_nao') return [p.id, true];
      if (p.tipo === 'escolha') return [p.id, opcao];
      if (p.tipo === 'multipla') return [p.id, [opcao]];
      return [p.id, p.tipo === 'link' ? 'https://exemplo.com.br' : `Resposta livre de ${p.id}`];
    }),
  );
}

function compilar(modelo: Modelo, objetivoId: string, respostas: Record<string, Resposta>) {
  const base = entradaDeTeste(configDeTeste({ objetivo: { id: objetivoId, respostas } }));
  const entrada = { ...base, perfil: { ...base.perfil, funcao: modelo.funcao, objetivos: modelo.objetivos } };
  return { entrada, saida: compilarPrompt(entrada) };
}
const casos = (filtro: (m: Modelo) => boolean) => modelos.filter(filtro).flatMap((m) => (m.objetivos ?? []).map((o) => ({ m, o, perguntas: o.perguntas ?? [] })));

describe.each<Formato>(['id', 'texto'])('respostas de opção guardadas pelo %s', (formato) => {
  it('Gestores: nenhum telefone da lista, nem a pergunta, aparece no texto compilado ou no manifesto', () => {
    const doisGestores = casos((m) => GESTORES.includes(m.chave));
    expect(doisGestores).toHaveLength(4);
    for (const { m, o, perguntas } of doisGestores) {
      expect(perguntas.map((p) => p.id), 'a pergunta continua na tela').toContain('quem-pode');
      const { saida } = compilar(m, o.id, responder(perguntas, formato));
      const tudo = `${saida.prompt}\n${JSON.stringify(saida.execucao)}`;
      const digitos = tudo.replace(/\D/g, '');
      for (const p of PEDACOS) expect(tudo.includes(p) || (/^\d+$/.test(p) && digitos.includes(p)), `${m.chave}/${o.id}: ${p}`).toBe(false);
      expect(tudo).not.toContain('Quem pode conversar com o Gestor?');
    }
  });

  it('todos os modelos: as outras respostas continuam nas instruções, uma linha por pergunta', () => {
    for (const { m, o, perguntas } of casos(() => true)) {
      const { entrada } = compilar(m, o.id, responder(perguntas, formato));
      const esperadas = perguntas.filter((p) => p.id !== 'quem-pode');
      const { linhas } = respostasDoObjetivo(entrada.perfil, entrada.config);
      expect(linhas, `${m.chave}/${o.id}`).toHaveLength(esperadas.length);
      esperadas.forEach((p, i) => expect(linhas[i]).toContain(`- ${p.texto} Resposta: `));
    }
  });
});

it('só com a lista respondida, o bloco de respostas nem aparece', () => {
  const { m, o } = casos((x) => x.chave === 'catalogo-gestor')[0]!;
  expect(compilar(m, o.id, { 'quem-pode': LISTA }).saida.prompt).not.toContain('Respostas do cliente:');
});

it('mudar a lista muda a identidade: o painel continua pedindo para testar e publicar de novo', () => {
  const { m, o } = casos((x) => x.chave === 'catalogo-gestor-relatorios')[0]!;
  const um = compilar(m, o.id, { 'quem-pode': '48 99876-1234' }).saida;
  const outro = compilar(m, o.id, { 'quem-pode': '48 99876-0000' }).saida;
  expect(outro.prompt).toBe(um.prompt);
  expect(outro.identidade).not.toBe(um.identidade);
  expect(outro.hash).not.toBe(um.hash);
});

// Ensaio da 2ª leva (21/12): agente publicado antes do #54 e do #68 não pode passar a mostrar "Publique de novo". As duas regras só mudam
// quais respostas viram linha no prompt; a identidade guardada na versão foi calculada com a pergunta como "texto", que fazia a mesma linha.
it.each([
  ['Gestor: a lista de quem pode conversar', 'catalogo-gestor', 'quem-pode', LISTA],
  ['Suporte: resposta antiga que não é link', 'catalogo-suporte', 'pagina-status', 'Veja no nosso site'],
  ['Suporte: resposta que já era link', 'catalogo-suporte', 'pagina-status', 'https://exemplo.com.br/status'],
])('a identidade de comportamento é a de quando a pergunta era texto comum: %s', (_nome, chave, perguntaId, resposta) => {
  const { m, o } = casos((x) => x.chave === chave).find((c) => c.perguntas.some((p) => p.id === perguntaId))!;
  const { entrada } = compilar(m, o.id, { [perguntaId]: resposta });
  // Mesmo texto de pergunta com outro id e tipo "texto": é como a versão publicada foi calculada (o id da pergunta não entra nas linhas).
  const comoAntes = { ...entrada.perfil, objetivos: entrada.perfil.objetivos!.map((x) => ({ ...x, perguntas: x.perguntas!.map((p) => (p.id === perguntaId ? { ...p, id: 'antes', tipo: 'texto' as const } : p)) })) };
  const linhasDeAntes = respostasDoObjetivo(comoAntes, { ...entrada.config, objetivo: { id: o.id, respostas: { antes: resposta } } });
  expect(linhasDeAntes.linhas).toHaveLength(1);
  expect(respostasParaIdentidade(entrada.perfil, entrada.config)).toEqual(linhasDeAntes);
  // A identidade usa essas linhas: com a pergunta fora do catálogo (sem linha nenhuma) ela é outra; com a mesma pergunta em "texto", é a mesma.
  const trocar = (troca: (p: PerguntaObjetivo) => PerguntaObjetivo[]) =>
    identidadeDeComportamento({ ...entrada, perfil: { ...entrada.perfil, objetivos: entrada.perfil.objetivos!.map((x) => ({ ...x, perguntas: x.perguntas!.flatMap((p) => (p.id === perguntaId ? troca(p) : [p])) })) } });
  expect(identidadeDeComportamento(entrada)).not.toBe(trocar(() => []));
  expect(identidadeDeComportamento(entrada)).toBe(trocar((p) => [{ ...p, tipo: 'texto' }]));
});
