'use client';

import { Alerta, BotaoLink } from '@/componentes';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { ehMaster } from '../../../_sessao/permissoes';
import { useAmbienteAgentes } from './ambiente';

const FALTA = 'Falta gerar o endereço do webhook, que é por onde o Uppchannel envia as mensagens ao agente.';

/** Agente sem webhook: o cliente gera na lista de agentes; na Área da Upp só o administrador, na aba Webhooks. PROPOSTA (textos da Upp). */
export function AvisoSemWebhook({ publicado }: { publicado: boolean }) {
  const { raiz, empresa } = useAmbienteAgentes();
  const master = ehMaster(useSessao().sessao);
  const [href, rotulo] = empresa ? [`/upp/empresas/${empresa.id}?aba=webhooks`, 'Abrir Webhooks'] : [raiz, 'Ir para a lista de agentes'];
  const acao = !empresa || master ? <BotaoLink href={href} variante="outline-primary" tamanho="sm">{rotulo}</BotaoLink> : undefined;
  const comoGerar = !empresa
    ? 'Na lista de agentes, abra o menu “...” do cartão deste agente e escolha “Webhook”.'
    : master
      ? 'Gere o endereço na aba Webhooks desta empresa.'
      : 'Peça a um administrador da Upp para gerar o endereço na aba Webhooks.';
  return publicado ? (
    <Alerta tom="warning" titulo="Publicado, mas ainda não recebe conversas" acao={acao}>{FALTA} {comoGerar}</Alerta>
  ) : (
    <Alerta tom="info" semAnuncio acao={acao}>{FALTA} {comoGerar}</Alerta>
  );
}
