const ENTIDADES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...',
  laquo: '"', raquo: '"', ldquo: '"', rdquo: '"', lsquo: "'", rsquo: "'", copy: '(c)', reg: '(r)',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', agrave: 'à', acirc: 'â', ecirc: 'ê',
  ocirc: 'ô', atilde: 'ã', otilde: 'õ', ccedil: 'ç', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó',
  Uacute: 'Ú', Agrave: 'À', Acirc: 'Â', Ecirc: 'Ê', Ocirc: 'Ô', Atilde: 'Ã', Otilde: 'Õ', Ccedil: 'Ç',
};

export function decodificarEntidades(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (inteira, nome: string) => {
    if (nome[0] === '#') {
      const codigo = nome[1]?.toLowerCase() === 'x' ? parseInt(nome.slice(2), 16) : parseInt(nome.slice(1), 10);
      if (!Number.isFinite(codigo) || codigo <= 0 || codigo > 0x10ffff) return ' ';
      try {
        return String.fromCodePoint(codigo);
      } catch {
        return ' ';
      }
    }
    return ENTIDADES[nome] ?? ENTIDADES[nome.toLowerCase()] ?? inteira;
  });
}

const BLOCOS_REMOVIDOS = ['script', 'style', 'noscript', 'template', 'svg', 'iframe', 'object', 'embed', 'canvas', 'head'];
const TAGS_DE_BLOCO =
  'address|article|aside|blockquote|br|dd|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul';

export interface TextoExtraido {
  titulo: string;
  texto: string;
}

/** Extrai o texto legível de um HTML: sem scripts, estilos, comentários nem marcação. */
export function extrairTextoHtml(html: string): TextoExtraido {
  // Só o início do documento: o título fica no <head>, e uma busca no arquivo todo seria quadrática com `<title>` repetido.
  const titulo = decodificarEntidades(/<title[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html.slice(0, 16384))?.[1] ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  let corpo = html.replace(/<!--[\s\S]*?(?:-->|$)/g, ' ').replace(/<!\[CDATA\[[\s\S]*?(?:\]\]>|$)/g, ' ');
  for (const tag of BLOCOS_REMOVIDOS) {
    // Remove o bloco inteiro; se não fechar, remove até o fim do documento.
    corpo = corpo.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?(?:<\\/${tag}\\s*>|$)`, 'gi'), ' ');
  }
  corpo = corpo
    .replace(new RegExp(`<\\/?(?:${TAGS_DE_BLOCO})\\b[^>]*(?:>|$)`, 'gi'), '\n')
    .replace(/<[^>]*(?:>|$)/g, ' ');
  const texto = decodificarEntidades(corpo)
    .replace(/[\t\f\v  ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { titulo, texto };
}
