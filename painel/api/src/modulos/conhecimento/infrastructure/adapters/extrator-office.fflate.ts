import { Injectable } from '@nestjs/common';
import { unzipSync } from 'fflate';
import { ErroProcessamento } from '../../domain/erros-item';
import { ARQUIVOS_NECESSARIOS, EXTRATORES_OFFICE } from '../../domain/extracao-office';
import { inspecionarZip } from '../../domain/inspecao-zip';
import { MENSAGEM_SEM_TEXTO } from '../../domain/tipos';
import type { ExtratorOffice } from '../../application/ports/extrator-office.port';

/** Limites contra "zip bomb", conferidos no diretório central ANTES de descompactar (`inspecionarZip`). */
export const MAX_ENTRADAS_ZIP = 5_000;
export const MAX_BYTES_ENTRADA = 20 * 1024 * 1024;
export const MAX_BYTES_TOTAL = 60 * 1024 * 1024;
const MENSAGEM_GRANDE = 'Este arquivo é grande demais depois de aberto. Divida-o em partes menores.';

@Injectable()
export class ExtratorOfficeFflate implements ExtratorOffice {
  async extrairTexto(conteudo: Buffer, extensao: string): Promise<string> {
    const extrair = EXTRATORES_OFFICE[extensao];
    const necessario = ARQUIVOS_NECESSARIOS[extensao];
    if (!extrair || !necessario) throw new ErroProcessamento(MENSAGEM_SEM_TEXTO);
    const formato = extensao.slice(1).toUpperCase();
    try {
      const bytes = new Uint8Array(conteudo.buffer, conteudo.byteOffset, conteudo.length);
      const limites = { maxEntradas: MAX_ENTRADAS_ZIP, maxBytesEntrada: MAX_BYTES_ENTRADA, maxBytesTotal: MAX_BYTES_TOTAL };
      inspecionarZip(bytes, limites);
      const declarados = new Map<string, number>();
      const arquivos = unzipSync(bytes, {
        filter: (f) => {
          if (f.originalSize > limites.maxBytesEntrada) throw new ErroProcessamento(MENSAGEM_GRANDE);
          const quer = necessario.test(f.name);
          if (quer) declarados.set(f.name, f.originalSize);
          return quer;
        },
      });
      const decodificador = new TextDecoder('utf-8');
      const pacote = new Map<string, string>();
      for (const [nome, dados] of Object.entries(arquivos)) {
        // O fflate trunca sem erro quando o tamanho declarado é menor que o real: texto cortado em silêncio não pode ser indexado.
        if (dados.length !== declarados.get(nome)) throw new ErroProcessamento(`Este arquivo ${formato} está corrompido.`);
        pacote.set(nome, decodificador.decode(dados));
      }
      const texto = extrair(pacote);
      if (!texto) throw new ErroProcessamento(MENSAGEM_SEM_TEXTO);
      return texto;
    } catch (erro) {
      if (erro instanceof ErroProcessamento) throw erro;
      throw new ErroProcessamento(`Não foi possível abrir este arquivo ${formato}. Ele pode estar corrompido ou protegido por senha.`);
    }
  }
}
