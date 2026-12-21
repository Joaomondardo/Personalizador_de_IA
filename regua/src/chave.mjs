// A chave do modelo: lida só do arquivo fora do repositório, nunca impressa. Toda mensagem de erro omite o conteúdo.
import { existsSync, readFileSync } from 'node:fs';
import { mascararChaves } from './relatorio.mjs';

export const CAMINHO_PADRAO = 'C:\\Users\\joaov\\regua-chave-openai.txt';
export const NOME_PROVEDOR = 'Régua OpenAI';
const TAMANHO_MINIMO = 20;

export const caminhoDaChave = (env = process.env) => env.REGUA_ARQUIVO_CHAVE || CAMINHO_PADRAO;

/** Lê a chave e tira espaços e quebras das pontas. Lança, sem citar o conteúdo, se o arquivo faltar ou não tiver o formato de uma chave. */
export function lerChave(caminho) {
  if (!existsSync(caminho)) throw new Error('O arquivo da chave não existe. Crie o arquivo com a chave do provedor (só a chave, numa linha).');
  let texto;
  try {
    texto = readFileSync(caminho, 'utf8');
  } catch {
    throw new Error('Não foi possível ler o arquivo da chave.');
  }
  const chave = texto.trim();
  if (!chave) throw new Error('O arquivo da chave está vazio (ou o editor ainda não salvou).');
  if (/\s/.test(chave)) throw new Error('O arquivo da chave tem espaço ou quebra de linha no meio: deixe só a chave.');
  if (chave.length < TAMANHO_MINIMO) throw new Error(`O conteúdo do arquivo da chave é curto demais para ser uma chave (menos de ${TAMANHO_MINIMO} caracteres).`);
  return chave;
}

export const mascarar = (chave) => `…${String(chave).slice(-4)}`;

/** Um modelo por id usado na grade (com os esforços de raciocínio usados), mais o de formatação e o do juiz. */
export function modelosDaGrade(grade) {
  const ordem = ['low', 'medium', 'high'];
  const mapa = new Map();
  const somar = (id, esforco) => {
    if (!mapa.has(id)) mapa.set(id, new Set());
    if (esforco) mapa.get(id).add(esforco);
  };
  for (const lista of Object.values(grade.grades)) for (const c of lista) somar(c.modelo, c.esforco);
  if (grade.formatacao) somar(grade.formatacao, null);
  if (grade.juiz) somar(grade.juiz.modelo, grade.juiz.esforco);
  return [...mapa.entries()].map(([id, esforcos]) => ({
    id,
    nome: id,
    esforcos: ordem.filter((e) => esforcos.has(e) || (esforcos.size > 0 && e === 'medium')),
    // A conta cliente só pode escolher modelo "oferecido" (escolha simples do modelo, 19/12): sem isto a API recusa o rascunho da régua.
    oferecer: true,
    ...(id === grade.formatacao ? { formatacao: true } : {}),
  }));
}

function semChave(texto, chave) {
  return mascararChaves(String(texto ?? '').split(chave).join('…'));
}

/** Cria o provedor da régua ou, se já existe ativo, atualiza a credencial e os modelos. */
export async function garantirProvedor(upp, chave, modelos) {
  const falhou = (oQue, r) => {
    const msg = r.corpo?.mensagem ? `: ${semChave(r.corpo.mensagem, chave).slice(0, 200)}` : '';
    return new Error(`${oQue} falhou (${r.status})${msg}`);
  };
  const lista = await upp.get('/providers');
  if (lista.status !== 200) throw falhou('Listar os provedores', lista);
  const existente = (lista.corpo?.itens ?? []).find((p) => p.nome === NOME_PROVEDOR && p.ativo !== false);
  if (existente) {
    const r = await upp.patch(`/providers/${existente.id}`, { credencial: chave, modelos });
    if (r.status !== 200) throw falhou('Atualizar o provedor da régua', r);
    return { provedorId: existente.id };
  }
  const r = await upp.post('/providers', { nome: NOME_PROVEDOR, tipo: 'openai', credencial: chave, modelos, urlPrecos: 'https://openai.com/api/pricing/' });
  if (r.status !== 201 && r.status !== 200) throw falhou('Criar o provedor da régua', r);
  return { provedorId: r.corpo.id };
}
