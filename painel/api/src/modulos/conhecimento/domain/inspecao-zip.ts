import { ErroProcessamento } from './erros-item';

export interface LimitesZip {
  maxEntradas: number;
  maxBytesEntrada: number;
  maxBytesTotal: number;
}

const MENSAGEM_INVALIDO = 'Este arquivo está corrompido ou não é um pacote válido.';
const MENSAGEM_GRANDE = 'Este arquivo é grande demais depois de aberto. Divida-o em partes menores.';

/**
 * Confere o diretório central do ZIP SEM descompactar nada: limites de entradas e de tamanho declarado, nomes únicos e seguros e
 * nenhuma entrada sobreposta (várias entradas apontando para os mesmos bytes comprimidos multiplicariam o trabalho de inflar:
 * um ZIP de centenas de KB travaria o processo). ZIP64 não é aceito (os pacotes aceitos ficam bem abaixo de 4 GB).
 */
export function inspecionarZip(z: Uint8Array, l: LimitesZip): void {
  const v = new DataView(z.buffer, z.byteOffset, z.byteLength);
  let eocd = -1;
  for (let i = z.length - 22; i >= Math.max(0, z.length - 22 - 65535); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new ErroProcessamento(MENSAGEM_INVALIDO);
  const total = v.getUint16(eocd + 10, true);
  const tamanhoDiretorio = v.getUint32(eocd + 12, true);
  const inicioDiretorio = v.getUint32(eocd + 16, true);
  if (total === 0xffff || inicioDiretorio === 0xffffffff || tamanhoDiretorio === 0xffffffff) throw new ErroProcessamento(MENSAGEM_INVALIDO);
  if (total > l.maxEntradas) throw new ErroProcessamento(MENSAGEM_GRANDE);
  if (inicioDiretorio + tamanhoDiretorio > eocd) throw new ErroProcessamento(MENSAGEM_INVALIDO);

  const faixas: Array<[number, number]> = [];
  const nomes = new Set<string>();
  const decodificador = new TextDecoder('utf-8');
  let soma = 0;
  let p = inicioDiretorio;
  for (let k = 0; k < total; k++) {
    if (p + 46 > eocd || v.getUint32(p, true) !== 0x02014b50) throw new ErroProcessamento(MENSAGEM_INVALIDO);
    const comprimido = v.getUint32(p + 20, true);
    const original = v.getUint32(p + 24, true);
    const tamNome = v.getUint16(p + 28, true);
    const tamExtra = v.getUint16(p + 30, true);
    const tamComentario = v.getUint16(p + 32, true);
    const deslocamento = v.getUint32(p + 42, true);
    if (comprimido === 0xffffffff || original === 0xffffffff || deslocamento === 0xffffffff) throw new ErroProcessamento(MENSAGEM_INVALIDO);
    if (p + 46 + tamNome > eocd) throw new ErroProcessamento(MENSAGEM_INVALIDO);
    const nome = decodificador.decode(z.subarray(p + 46, p + 46 + tamNome));
    if (nomes.has(nome) || nome.startsWith('/') || nome.split('/').includes('..') || nome.includes('\\')) throw new ErroProcessamento(MENSAGEM_INVALIDO);
    nomes.add(nome);
    soma += original;
    if (original > l.maxBytesEntrada || soma > l.maxBytesTotal) throw new ErroProcessamento(MENSAGEM_GRANDE);
    faixas.push([deslocamento, deslocamento + 30 + tamNome + comprimido]);
    p += 46 + tamNome + tamExtra + tamComentario;
  }
  faixas.sort((a, b) => a[0] - b[0]);
  for (let k = 1; k < faixas.length; k++) {
    if (faixas[k]![0] < faixas[k - 1]![1]) throw new ErroProcessamento(MENSAGEM_INVALIDO);
  }
}
