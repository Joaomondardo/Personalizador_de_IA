import { describe, expect, it } from 'vitest';
import { extrairTextoHtml } from '../domain/extracao-html';

describe('extração de texto do HTML', () => {
  it('tira scripts, estilos, comentários e marcação, e decodifica entidades', () => {
    const html = `<!doctype html><html><head><title>Loja &amp; Cia</title><style>.a{color:red}</style>
      <script>var segredo = "NAO";</script></head>
      <body><!-- comentário --><h1>Horário</h1><p>Abrimos das 9h às 18h.<br>Fechamos aos domingos.</p>
      <script>document.write("NAO")</script><noscript>sem js</noscript><ul><li>Pix</li><li>Boleto &#233;</li></ul></body></html>`;
    const { titulo, texto } = extrairTextoHtml(html);
    expect(titulo).toBe('Loja & Cia');
    expect(texto).toContain('Horário');
    expect(texto).toContain('Abrimos das 9h às 18h.');
    expect(texto).toContain('Boleto é');
    expect(texto).not.toMatch(/segredo|NAO|color:red|comentário|sem js|<|>/);
  });

  it('script sem fechamento não vaza para o texto', () => {
    expect(extrairTextoHtml('<p>Oi</p><script>alert(1)').texto).toBe('Oi');
  });

  it('página sem texto devolve vazio', () => {
    expect(extrairTextoHtml('<html><body><script>x</script></body></html>').texto).toBe('');
  });
});
