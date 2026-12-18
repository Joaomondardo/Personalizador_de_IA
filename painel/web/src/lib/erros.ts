import { ErroApi } from './api';

/** Mensagem pronta para mostrar ao usuario. A API ja devolve texto em pt-BR. */
export function mensagemDeErro(e: unknown): string {
  if (e instanceof ErroApi && (e.status === 413 || e.codigo === 'CORPO_MUITO_GRANDE')) return 'O conteúdo enviado é grande demais. Reduza o tamanho e tente de novo.';
  return e instanceof ErroApi ? e.message : 'Algo deu errado. Tente novamente em instantes.';
}

export function codigoDeErro(e: unknown): string | undefined {
  return e instanceof ErroApi ? e.codigo : undefined;
}

/** Mapa campo -> mensagem dos erros de validacao (400 com `campos`). */
export function errosPorCampo(e: unknown): Record<string, string> {
  const saida: Record<string, string> = {};
  if (e instanceof ErroApi) for (const c of e.campos) if (!(c.campo in saida)) saida[c.campo] = c.mensagem;
  return saida;
}
