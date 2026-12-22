import { Alerta } from '@/componentes';

/**
 * Aviso para a Upp na confirmação de publicar (DEV-361, 8.1): o rascunho leva alteração do cliente. Não impede publicar. Texto aprovado pelo João em 21/12.
 * Encaixe no `ModalPublicar.tsx`, logo acima de `<RevisaoFinal />`, que mostra o que mudou. A revisão final é relida a cada abertura; o
 * `agente` da tela só vale se ela não carregou:
 * `<AvisoAlteracoesDoCliente mostrar={(revisao.dados ?? agente).alteracoesDoClienteNaoPublicadas} />`
 * A API só manda o campo para a Upp: na tela do cliente, nada aparece.
 */
export function AvisoAlteracoesDoCliente({ mostrar }: { mostrar: boolean | undefined }) {
  if (!mostrar) return null;
  return <Alerta tom="warning">Este rascunho tem alterações feitas pelo cliente que ainda não foram publicadas. Ao publicar, elas também vão ao ar.</Alerta>;
}
