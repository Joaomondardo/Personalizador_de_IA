// O guia da equipe Upp so chega ao navegador depois que a API confirma uma conta da Upp (GET /upp-guide). Sem sessao, nada do que o painel
// entrega traz texto dele: nem os arquivos do build de producao (JavaScript e paginas prontas, inclusive os da Area da Upp), nem a resposta
// de /upp/guias. A lista na tela da Upp, na ordem, e a busca dela ficam em guia-tarefas.spec.ts.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { semMarcacao } from '../src/app/_guias/busca';
import { TAREFAS_CLIENTE } from '../src/app/_guias/tarefas';
import type { Tarefa } from '../src/app/_guias/tipos';
import { entrarComo, guiaDaUpp } from './ajudantes';
import { expect, test } from './fixtures';

const NEXT = join(__dirname, '..', '.next');

function arquivos(pasta: string, extensoes: RegExp): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n);
    if (statSync(c).isDirectory()) return arquivos(c, extensoes);
    return extensoes.test(n) ? [c] : [];
  });
}

/** Desfaz os escapes de JavaScript, JSON e HTML, para comparar com o texto como a pessoa le. */
const decodificar = (conteudo: string) =>
  conteudo
    .replace(/\\+u([0-9a-f]{4})|\\+x([0-9a-f]{2})/gi, (_, u, x) => String.fromCharCode(parseInt(u ?? x, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\\+(["'`])/g, '$1')
    // Negrito e link do guia, como `semMarcacao`; aqui o "[" nao pode ser o de uma lista do codigo em volta.
    .replace(/\*\*/g, '')
    .replace(/\[([^[\]]+)\]\([a-z0-9-]+\)/g, '$1');

/** As formas em que um texto pode aparecer no que o painel entrega: JavaScript, JSON dentro de HTML, HTML e acentos escapados. */
const formasEscritas = (t: string) => [
  JSON.stringify(t),
  JSON.stringify(JSON.stringify(t)),
  t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;'),
  JSON.stringify(t).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`),
];

/**
 * Cada texto que o guia mostra (titulos, passos, celulas...), um a um. Curtos demais nao servem, nem os sinonimos: sao palavras de busca, que
 * as telas tambem usam (ex.: "não aparece para o cliente", na tela de perfis).
 */
const cadaTexto = (v: unknown): string[] => (typeof v === 'string' ? [semMarcacao(v).trim()] : v && typeof v === 'object' ? Object.values(v).flatMap(cadaTexto) : []);
const textos = (tarefas: readonly Tarefa[]) => tarefas.flatMap((t) => cadaTexto([t.titulo, t.blocos])).filter((t) => t.length >= 20);

test.describe('o texto do guia da Upp so sai da API, para uma conta da Upp', () => {
  const doCliente = textos(TAREFAS_CLIENTE);
  /** Textos que so existem no guia da Upp. */
  let soDaUpp: string[];
  const achados = (conteudo: string) => soDaUpp.filter((t) => decodificar(conteudo).includes(t));

  test.beforeAll(async () => {
    const guia = await guiaDaUpp();
    soDaUpp = [...new Set([guia.descricao, ...textos(guia.tarefas)])].filter((t) => !doCliente.some((c) => c.includes(t)));
    expect(soDaUpp.length).toBeGreaterThan(80);
    // Controle: escrito em qualquer das formas, cada texto e reconhecido (senao os testes abaixo passariam sem conferir nada).
    expect(soDaUpp.filter((t) => formasEscritas(t).some((f) => !decodificar(f).includes(t)))).toEqual([]);
  });

  test('sem sessao: nenhum arquivo do painel, nem os da Area da Upp, traz texto do guia da Upp', () => {
    expect(existsSync(join(NEXT, 'BUILD_ID')), 'rode "next build" antes: este teste le os arquivos do build de producao').toBe(true);
    // O que qualquer pessoa baixa sem entrar: tudo em /_next/static e as paginas prontas (HTML e dados da navegacao).
    const js = arquivos(join(NEXT, 'static'), /\.(js|css|json|map|txt)$/);
    const paginas = arquivos(join(NEXT, 'server', 'app'), /\.(html|rsc)$/);
    const nomes = [...js, ...paginas].map((a) => relative(NEXT, a));
    expect(nomes.filter((n) => /app\/\(upp\)\/upp\/guias\/page-[^/]+\.js$/.test(n)), 'JavaScript da pagina de guias da Upp').toHaveLength(1);
    expect(nomes).toEqual(expect.arrayContaining(['server/app/upp/guias.html', 'server/app/upp/guias.rsc']));
    // Controle: a mesma leitura encontra o guia do cliente, que vai no JavaScript.
    const jsLido = js.map((a) => decodificar(readFileSync(a, 'utf8'))).join('\n');
    expect(doCliente.filter((t) => t.length > 60 && !jsLido.includes(t)), 'texto do guia do cliente que o leitor nao reconhece').toEqual([]);

    const vazamentos = [...js, ...paginas].flatMap((a) => {
      const t = achados(readFileSync(a, 'utf8'));
      return t.length ? [`${relative(NEXT, a)}: ${t.length} textos, ex.: "${t[0]!.slice(0, 80)}"`] : [];
    });
    expect(vazamentos).toEqual([]);
  });

  test('sem sessao: a resposta de /upp/guias (pagina e dados da navegacao) nao traz texto do guia da Upp', async ({ request }) => {
    for (const headers of [{}, { RSC: '1' }] as Array<Record<string, string>>) {
      const r = await request.get('/upp/guias', { headers });
      expect(r.status()).toBe(200);
      expect(r.headers()['content-type']).toContain(headers.RSC ? 'text/x-component' : 'text/html');
      const conteudo = await r.text();
      expect(conteudo).toContain('Guias');
      expect(achados(conteudo).length, `textos do guia da Upp na resposta ${headers.RSC ? 'da navegacao' : 'em HTML'}`).toBe(0);
    }
  });

  test('a API recusa quem nao e da Upp: 401 sem sessao e 403 com conta de cliente, sem texto do guia', async ({ request, context }) => {
    const semSessao = await request.get('/api/upp-guide');
    expect(semSessao.status()).toBe(401);
    expect(achados(await semSessao.text())).toEqual([]);

    await entrarComo(context, 'alfa');
    const cliente = await context.request.get('/api/upp-guide');
    expect(cliente.status()).toBe(403);
    expect(await cliente.json()).toMatchObject({ codigo: 'ACESSO_NEGADO' });
    expect(achados(await cliente.text())).toEqual([]);
  });
});
