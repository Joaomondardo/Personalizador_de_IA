import { ErroApi } from '@/lib/api';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { textoDeRecusaAdmin } from '../../../../_api/administradores-upp';

export interface FalhaDeEscrita {
  /** Mensagem para o topo do modal. */
  geral: string | null;
  /** Mensagens junto de cada campo (400 com `campos`). */
  campos: Record<string, string>;
  /** A lista pode estar desatualizada (409 de estado ou resultado incerto): recarregar. */
  recarregar: boolean;
}

/** 409 que mostra que a lista na tela esta velha: a pessoa ja tem, ou ja nao tem, um acesso. */
const LISTA_VELHA = ['MASTER_JA_CONCEDIDO', 'MASTER_NAO_CONCEDIDO', 'EQUIPE_JA_CONCEDIDA', 'EQUIPE_NAO_CONCEDIDA'];
const CONFIRA = ' Confira na lista se a alteração foi feita.';

/** Traduz o erro de conceder/revogar. 401 nao passa por aqui: quem chama entrega ao `tratarErro` da sessao antes. */
export function falhaDeEscrita(e: unknown): FalhaDeEscrita {
  if (e instanceof ErroApi) {
    const campos = e.status === 400 ? errosPorCampo(e) : {};
    const texto = textoDeRecusaAdmin(e.status, e.codigo);
    const estado409 = e.status === 409 && LISTA_VELHA.includes(e.codigo);
    // Rede caiu (0) ou erro 500/502/504 sem codigo de recusa: a gravacao pode ter terminado. Recarrega e manda conferir.
    const incerto = e.status === 0 || e.status === 500 || e.status === 502 || e.status === 504;
    if (Object.keys(campos).length > 0) return { geral: null, campos, recarregar: estado409 };
    const base = texto ?? mensagemDeErro(e);
    return { geral: incerto ? base + CONFIRA : base, campos: {}, recarregar: estado409 || incerto };
  }
  return { geral: mensagemDeErro(e) + CONFIRA, campos: {}, recarregar: true };
}

/**
 * Depois de renderizar a falha, leva o foco ao primeiro campo invalido (num grupo de opcoes, a primeira opcao) ou, sem campo, ao bloco de erro do topo
 * (WCAG 2.4.3 e 3.3.1): o botao de enviar fica desligado durante o envio e perde o foco.
 */
export function focarFalha(raiz: HTMLElement | null): void {
  // Depois de uma chamada assincrona o React pode renderizar a falha um pouco depois: tenta por ate ~0,5 s.
  let tentativas = 0;
  const tentar = () => {
    const alvo = raiz?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalido] input') ?? raiz?.querySelector<HTMLElement>('[data-falha]');
    if (alvo) alvo.focus();
    else if (++tentativas < 15) window.setTimeout(tentar, 35);
  };
  window.setTimeout(tentar, 0);
}
