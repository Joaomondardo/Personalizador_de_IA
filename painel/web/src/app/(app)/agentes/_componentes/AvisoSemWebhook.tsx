'use client';

import { Alerta, Botao, BotaoLink } from '@/componentes';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { ehMaster } from '../../../_sessao/permissoes';
import { useAmbienteAgentes } from './ambiente';

const FALTA = 'Falta gerar o endereço do webhook, que é por onde o Uppchannel envia as mensagens ao agente.';

/**
 * Agente sem webhook. O gestor da empresa gera aqui, sem sair do editor (D5 I4); os demais do cliente leem o aviso. Na Área da Upp, só o
 * administrador gera, na aba Webhooks da empresa. Textos aprovados pelo João em 21/12.
 */
export function AvisoSemWebhook({ publicado, aoGerar }: { publicado: boolean; aoGerar: () => void }) {
  const { empresa } = useAmbienteAgentes();
  const { sessao } = useSessao();
  const { acao, comoGerar } = empresa
    ? ehMaster(sessao)
      ? { acao: <BotaoLink href={`/upp/empresas/${empresa.id}?aba=webhooks`} variante="outline-primary" tamanho="sm">Abrir Webhooks</BotaoLink>, comoGerar: 'Gere o endereço na aba Webhooks desta empresa.' }
      : { comoGerar: 'Peça a um administrador da Upp para gerar o endereço na aba Webhooks.' }
    : sessao.papel === 'CLIENTE_GESTOR'
      ? { acao: <Botao variante="outline-primary" tamanho="sm" onClick={aoGerar}>Gerar webhook</Botao>, comoGerar: 'Gere aqui, pelo botão "Gerar webhook".' }
      : { comoGerar: 'Peça ao gestor da empresa para gerar o webhook.' };
  return publicado ? (
    <Alerta tom="warning" titulo="Publicado, mas ainda não recebe conversas" acao={acao}>{FALTA} {comoGerar}</Alerta>
  ) : (
    <Alerta tom="info" semAnuncio acao={acao}>{FALTA} {comoGerar}</Alerta>
  );
}
