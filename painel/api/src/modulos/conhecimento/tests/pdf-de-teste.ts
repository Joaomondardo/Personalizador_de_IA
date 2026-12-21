/** PDF mínimo e válido com `n` páginas, cada uma com um texto (ou sem texto nenhum, como um escaneado). */
export function pdfComPaginas(n: number, comTexto = true): Buffer {
  const objetos: string[] = [];
  const idsPaginas: number[] = [];
  objetos.push('<< /Type /Catalog /Pages 2 0 R >>'); // 1
  objetos.push(''); // 2 (preenchido depois)
  objetos.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'); // 3
  for (let i = 1; i <= n; i++) {
    const idPagina = objetos.length + 1;
    const idConteudo = idPagina + 1;
    idsPaginas.push(idPagina);
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 3 0 R >> >> /Contents ${idConteudo} 0 R >>`);
    const fluxo = comTexto ? `BT /F1 12 Tf 20 100 Td (Pagina ${i} do teste) Tj ET` : '0 0 10 10 re f';
    objetos.push(`<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`);
  }
  objetos[1] = `<< /Type /Pages /Kids [${idsPaginas.map((id) => `${id} 0 R`).join(' ')}] /Count ${n} >>`;
  let saida = '%PDF-1.4\n';
  const offsets: number[] = [];
  objetos.forEach((o, i) => {
    offsets.push(saida.length);
    saida += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = saida.length;
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  saida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(saida, 'latin1');
}
