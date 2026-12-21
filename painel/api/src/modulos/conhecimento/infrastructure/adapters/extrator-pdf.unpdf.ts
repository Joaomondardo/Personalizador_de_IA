import { Inject, Injectable, Optional } from '@nestjs/common';
import type { ExtratorPdf } from '../../application/ports/extrator-pdf.port';
import { ErroProcessamento } from '../../domain/erros-item';
import { MENSAGEM_PDF_ILEGIVEL } from '../../domain/tipos';

interface PaginaPdf {
  getTextContent(): Promise<{ items: Array<{ str?: string; hasEOL?: boolean }> }>;
}
interface DocumentoPdf {
  numPages: number;
  getPage(numero: number): Promise<PaginaPdf>;
  destroy?(): Promise<void>;
}
interface ModuloUnpdf {
  getDocumentProxy(fonte: Uint8Array): Promise<DocumentoPdf>;
}

export interface OpcoesExtratorPdf {
  maxPaginas?: number;
  tempoMaximoMs?: number;
  maxCaracteres?: number;
  /** Só para testes (o `new Function` não funciona dentro do vitest): como carregar o módulo. */
  carregarModulo?: () => Promise<unknown>;
}
export const OPCOES_EXTRATOR_PDF = Symbol('OPCOES_EXTRATOR_PDF');

/** Limites contra PDF malicioso ou gigante (o extrator roda no mesmo processo da API). */
const MAX_PAGINAS = 300;
const TEMPO_MAXIMO_MS = 60_000;
const MAX_CARACTERES = 5_000_000;

/**
 * `unpdf` é só ESM e este projeto compila para CommonJS: o `import()` nativo precisa sobreviver à compilação
 * (o TypeScript o trocaria por `require`). Por isso passa por `new Function`.
 */
const importarEsm = new Function('modulo', 'return import(modulo)') as (modulo: string) => Promise<unknown>;

/**
 * O leitor de PDF fica com a memória que recebe. Copiar 20 MB por PDF derrubava a API de 384 MB, então ele recebe o próprio arquivo.
 * Só um pedaço de memória compartilhada (buffer pequeno do Node) é copiado, para não levar junto o que é de outros.
 */
function semCopiar(conteudo: Buffer): Uint8Array {
  const { buffer, byteLength } = conteudo;
  return buffer instanceof ArrayBuffer && buffer.byteLength === byteLength ? new Uint8Array(buffer) : new Uint8Array(conteudo);
}

/**
 * Extrai o texto página a página, com teto de páginas, de caracteres e de tempo. O prazo é conferido entre as
 * páginas e cada operação corre contra ele; um trecho síncrono e longo dentro de uma única página não é
 * interrompível no mesmo processo (a recomendação em docs/architecture.md é isolar o worker de PDF).
 */
@Injectable()
export class ExtratorPdfUnpdf implements ExtratorPdf {
  private modulo?: Promise<ModuloUnpdf>;
  private readonly maxPaginas: number;
  private readonly tempoMaximoMs: number;
  private readonly maxCaracteres: number;
  private readonly carregar: () => Promise<unknown>;

  constructor(@Optional() @Inject(OPCOES_EXTRATOR_PDF) opcoes?: OpcoesExtratorPdf) {
    this.maxPaginas = opcoes?.maxPaginas ?? MAX_PAGINAS;
    this.tempoMaximoMs = opcoes?.tempoMaximoMs ?? TEMPO_MAXIMO_MS;
    this.maxCaracteres = opcoes?.maxCaracteres ?? MAX_CARACTERES;
    this.carregar = opcoes?.carregarModulo ?? (() => importarEsm('unpdf'));
  }

  extrairTexto(conteudo: Buffer): Promise<{ texto: string; paginas: number }> {
    return this.comDocumento(conteudo, async (documento, limite) => {
      if (!(documento.numPages >= 1)) throw new ErroProcessamento(MENSAGEM_PDF_ILEGIVEL);
      if (documento.numPages > this.maxPaginas) {
        throw new ErroProcessamento(`Este PDF tem páginas demais (${documento.numPages}). O máximo é ${this.maxPaginas}. Divida o arquivo em partes menores.`);
      }
      const paginas: string[] = [];
      let total = 0;
      for (let n = 1; n <= documento.numPages; n++) {
        const pagina = await this.comPrazo(documento.getPage(n), limite);
        const conteudoPagina = await this.comPrazo(pagina.getTextContent(), limite);
        const texto = conteudoPagina.items
          .filter((i) => i.str != null)
          .map((i) => i.str + (i.hasEOL ? '\n' : ''))
          .join('');
        total += texto.length;
        if (total > this.maxCaracteres) throw new ErroProcessamento('O texto deste PDF é grande demais para ser processado. Divida o arquivo em partes menores.');
        paginas.push(texto);
      }
      const texto = paginas.join('\n').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n');
      return { texto, paginas: documento.numPages };
    });
  }

  /** Abre o PDF dentro do prazo, entrega a `usar` e sempre fecha. Falha desconhecida vira "PDF ilegível". */
  private async comDocumento<T>(conteudo: Buffer, usar: (documento: DocumentoPdf, limite: number) => Promise<T>): Promise<T> {
    this.modulo ??= this.carregar() as Promise<ModuloUnpdf>;
    let documento: DocumentoPdf | undefined;
    try {
      const { getDocumentProxy } = await this.modulo.catch((erro: unknown) => {
        this.modulo = undefined; // não guarda a falha de carregamento
        throw erro;
      });
      const limite = Date.now() + this.tempoMaximoMs;
      documento = await this.comPrazo(getDocumentProxy(semCopiar(conteudo)), limite);
      return await usar(documento, limite);
    } catch (erro) {
      if (erro instanceof ErroProcessamento) throw erro;
      throw new ErroProcessamento(MENSAGEM_PDF_ILEGIVEL);
    } finally {
      await documento?.destroy?.().catch(() => undefined);
    }
  }

  /** Corre a operação contra o prazo total; estourou, vira erro definitivo em linguagem simples. */
  private comPrazo<T>(operacao: Promise<T>, limite: number): Promise<T> {
    const restante = limite - Date.now();
    if (restante <= 0) {
      void operacao.catch(() => undefined);
      return Promise.reject(new ErroProcessamento('A leitura deste PDF demorou demais e foi interrompida. Tente um arquivo menor.'));
    }
    let timer: NodeJS.Timeout | undefined;
    const prazo = new Promise<never>((_, falha) => {
      timer = setTimeout(() => falha(new ErroProcessamento('A leitura deste PDF demorou demais e foi interrompida. Tente um arquivo menor.')), restante);
    });
    return Promise.race([operacao, prazo]).finally(() => clearTimeout(timer));
  }
}
