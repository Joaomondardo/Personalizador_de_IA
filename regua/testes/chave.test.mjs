import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { caminhoDaChave, garantirProvedor, lerChave, mascarar, modelosDaGrade } from '../src/chave.mjs';

// Só chaves falsas, criadas aqui em pasta temporária.
const FALSA = 'chave-falsa-para-teste-1234567890';

function comArquivo(conteudo, fn) {
  const pasta = mkdtempSync(join(tmpdir(), 'regua-chave-'));
  const arq = join(pasta, 'chave.txt');
  if (conteudo !== null) writeFileSync(arq, conteudo);
  try {
    return fn(arq);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

test('tira espaços e quebras das pontas', () => {
  assert.equal(comArquivo(`  ${FALSA}\r\n`, lerChave), FALSA);
});

for (const [caso, conteudo] of [
  ['inexistente', null],
  ['vazio', ''],
  ['só espaços', '   \r\n'],
  ['com espaço no meio', 'chave-falsa-para teste-1234567890'],
  ['curto demais', 'chave-curta'],
]) {
  test(`arquivo ${caso}: lança sem mostrar o conteúdo`, () => {
    comArquivo(conteudo, (arq) => {
      assert.throws(
        () => lerChave(arq),
        (e) => {
          if (conteudo && conteudo.trim()) {
            assert.ok(!e.message.includes(conteudo.trim()), 'a mensagem mostrou o conteúdo');
            for (const parte of conteudo.trim().split(/\s+/)) assert.ok(!e.message.includes(parte), 'a mensagem mostrou parte do conteúdo');
          }
          return true;
        },
      );
    });
  });
}

test('mascarar mostra só os 4 últimos', () => {
  assert.equal(mascarar(FALSA), '…7890');
});

test('caminho da chave: REGUA_ARQUIVO_CHAVE ou o padrão', () => {
  assert.equal(caminhoDaChave({ REGUA_ARQUIVO_CHAVE: 'D:/x.txt' }), 'D:/x.txt');
  assert.equal(caminhoDaChave({}), 'C:\\Users\\joaov\\regua-chave-openai.txt');
});

test('modelos da grade: um por modelo, com os esforços usados, mais formatação e juiz', () => {
  const grade = {
    juiz: { modelo: 'j', esforco: 'high' },
    formatacao: 'f',
    grades: { a: [{ modelo: 'm1', esforco: 'low' }, { modelo: 'm1', esforco: 'high' }], b: [{ modelo: 'm2', esforco: null }, { modelo: 'f', esforco: 'medium' }] },
  };
  const ms = modelosDaGrade(grade);
  assert.deepEqual(ms.find((m) => m.id === 'm1').esforcos, ['low', 'medium', 'high']);
  assert.deepEqual(ms.find((m) => m.id === 'm2').esforcos, []);
  assert.equal(ms.find((m) => m.id === 'f').formatacao, true);
  assert.ok(ms.some((m) => m.id === 'j'));
  assert.equal(new Set(ms.map((m) => m.id)).size, ms.length);
});

function uppFalso(provedores) {
  const chamadas = [];
  return {
    chamadas,
    get: async (c) => (chamadas.push(['GET', c]), { status: 200, corpo: { itens: provedores } }),
    post: async (c, corpo) => (chamadas.push(['POST', c, corpo]), { status: 201, corpo: { id: 'novo' } }),
    patch: async (c, corpo) => (chamadas.push(['PATCH', c, corpo]), { status: 200, corpo: { id: c.split('/').pop() } }),
  };
}

test('garantirProvedor cria o provedor quando não existe', async () => {
  const upp = uppFalso([]);
  const r = await garantirProvedor(upp, FALSA, [{ id: 'm1', nome: 'm1', esforcos: [] }]);
  assert.equal(r.provedorId, 'novo');
  const post = upp.chamadas.find((c) => c[0] === 'POST');
  assert.equal(post[2].nome, 'Régua OpenAI');
  assert.equal(post[2].credencial, FALSA);
});

test('garantirProvedor atualiza a credencial do que já existe ativo', async () => {
  const upp = uppFalso([{ id: 'p1', nome: 'Régua OpenAI', ativo: true }]);
  const r = await garantirProvedor(upp, FALSA, [{ id: 'm1', nome: 'm1', esforcos: [] }]);
  assert.equal(r.provedorId, 'p1');
  assert.ok(upp.chamadas.some((c) => c[0] === 'PATCH' && c[1] === '/providers/p1' && c[2].credencial === FALSA));
  assert.ok(!upp.chamadas.some((c) => c[0] === 'POST'));
});

test('erro do provedor não mostra a chave', async () => {
  const upp = { ...uppFalso([]), post: async () => ({ status: 400, corpo: { mensagem: `recusada ${FALSA}` } }) };
  await assert.rejects(() => garantirProvedor(upp, FALSA, [{ id: 'm1', nome: 'm1', esforcos: [] }]), (e) => !e.message.includes(FALSA));
});
