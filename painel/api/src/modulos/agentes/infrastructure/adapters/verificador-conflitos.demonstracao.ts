import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { ResultadoVerificacao, VerificadorConflitos } from '../../application/ports/verificador-conflitos.port';
import { normalizarTexto, type EntradaChecagem } from '../../domain/services/checagem-conflito';

// PROPOSTA: frase fixa da demonstração (sem IA, sem rede, custo zero).
const FRASE_DEMONSTRACAO = 'Este item aparece em dois lugares que pedem o contrário um do outro.';

/**
 * Verificador de demonstração: sem rede e sem chave. Aponta conflito quando o mesmo texto (sem acento, caixa, pontuação e espaço repetido)
 * está em "Temas a evitar" e em "Sempre mencionar", ou em "Outras regras" e em "Temas a evitar".
 */
export class VerificadorConflitosDemonstracao implements VerificadorConflitos {
  async verificar(_ctx: ContextoAcesso, entrada: EntradaChecagem, _sinal: AbortSignal): Promise<ResultadoVerificacao> {
    const temas = entrada.itens.filter((i) => i.lista === 'regras.temasEvitar');
    const conflitos: Array<{ frase: string; itens: string[] }> = [];
    for (const tema of temas) {
      const chave = normalizarTexto(tema.texto);
      if (!chave) continue;
      for (const outra of ['regras.informacoesMencionar', 'regras.cliente'] as const) {
        const par = entrada.itens.find((i) => i.lista === outra && normalizarTexto(i.texto) === chave);
        if (par) conflitos.push({ frase: FRASE_DEMONSTRACAO, itens: [tema.codigo, par.codigo] });
      }
    }
    return { resposta: { conflitos }, modo: 'DEMONSTRACAO', modelo: 'demonstracao', tokensEntrada: 0, tokensSaida: 0, provedorId: null };
  }
}
