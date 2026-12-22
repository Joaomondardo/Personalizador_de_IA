'use client';

import { useEffect, useRef, useState } from 'react';
import { Alerta, Botao, Modal, ValorCopiavel, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { enderecoCompleto } from '@/lib/enderecoWebhook';
import { mensagemDeErro } from '@/lib/erros';
import { formatarDataHora } from '@/lib/formatar';
import { ROTULO_CANAL } from '../../../_api/agentes';
import { webhooksApi, type WebhookDoAgente } from '../../../_api/webhooks';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { AvisoFila, type EstadoFila } from './AvisoFilaWebhook';

type Estado = { situacao: 'carregando' } | { situacao: 'erro'; texto: string; tentar: boolean } | { situacao: 'pronto'; dados: WebhookDoAgente };

function textoDoErro(e: unknown): { texto: string; tentar: boolean } {
  if (e instanceof ErroApi && e.status === 403) return { texto: 'Você não tem permissão para ver o webhook deste agente.', tentar: false };
  if (e instanceof ErroApi && e.status === 404) return { texto: 'Não encontramos este agente. Ele pode ter sido removido.', tentar: false };
  return { texto: mensagemDeErro(e), tentar: true };
}

/**
 * Webhook do agente na visao do cliente. O gestor ve e copia o endereco, gera o primeiro e troca o caminho
 * (o antigo para de funcionar na hora). Revogar segue so com a Upp. `aoAlterado` avisa a lista para atualizar o cartao.
 */
export function ModalWebhookAgente({ agente, aoFechar, aoAlterado }: { agente: { id: string; nome: string } | null; aoFechar: () => void; aoAlterado?: () => void }) {
  const { tratarErro, sessao } = useSessao();
  const toast = useToast();
  const [estado, setEstado] = useState<Estado>({ situacao: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  const [trocando, setTrocando] = useState(false);
  const [fila, setFila] = useState<EstadoFila | null>(null);
  const [cancelarFila, setCancelarFila] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const foco = useRef<HTMLDivElement>(null);
  const agenteId = agente?.id ?? null;
  const ehGestor = sessao.papel === 'CLIENTE_GESTOR';

  // Busca so ao abrir o modal.
  useEffect(() => {
    if (!agenteId) return;
    const ctl = new AbortController();
    setEstado({ situacao: 'carregando' });
    setTrocando(false);
    setErroAcao(null);
    webhooksApi
      .doAgente(agenteId, ctl.signal)
      .then((dados) => setEstado({ situacao: 'pronto', dados }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        if (tratarErro(e)) return;
        setEstado({ situacao: 'erro', ...textoDoErro(e) });
      });
    return () => ctl.abort();
  }, [agenteId, tentativa, tratarErro]);

  // Ao pedir a troca, busca a fila do agente. Falhar aqui nao impede a acao.
  useEffect(() => {
    if (!agenteId || !trocando) {
      setFila(null);
      return;
    }
    const ctl = new AbortController();
    setFila({ situacao: 'carregando' });
    setCancelarFila(true);
    webhooksApi
      .filaDoAgente(agenteId, ctl.signal)
      .then((f) => setFila({ situacao: 'pronta', fila: f }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setFila({ situacao: 'falhou' });
      });
    return () => ctl.abort();
  }, [agenteId, trocando]);

  // A troca de tela remove o botao clicado: leva o foco para o conteudo da nova tela.
  useEffect(() => {
    if (agenteId) foco.current?.focus();
  }, [trocando, estado.situacao, agenteId]);

  const pendentes = fila?.situacao === 'pronta' ? fila.fila.pendentes : 0;
  const cancelar = cancelarFila && pendentes > 0;
  const configurado = estado.situacao === 'pronto' && estado.dados.configurado && Boolean(estado.dados.caminho);

  async function gerar(troca: boolean) {
    if (!agenteId || estado.situacao !== 'pronto') return;
    const anterior = estado.dados;
    setOcupado(true);
    setErroAcao(null);
    try {
      const r = await webhooksApi.gerarDoAgente(agenteId, troca && cancelar ? { cancelarFila: true } : {});
      setEstado({ situacao: 'pronto', dados: { ...anterior, configurado: true, caminho: r.caminho, geradoEm: new Date().toISOString() } });
      setTrocando(false);
      if (troca) {
        const n = r.filaCancelada ?? 0;
        toast.sucesso(`Endereço trocado. O anterior parou de funcionar.${n > 0 ? (n === 1 ? ' 1 mensagem da fila foi cancelada.' : ` ${n} mensagens da fila foram canceladas.`) : ''}`);
      } else {
        toast.sucesso('Webhook gerado.');
      }
      aoAlterado?.();
    } catch (e) {
      if (!tratarErro(e)) setErroAcao(mensagemDeErro(e));
    } finally {
      setOcupado(false);
    }
  }

  function fechar() {
    if (!ocupado) aoFechar();
  }

  const rodape = trocando ? (
    <>
      <Botao variante="outline-primary" onClick={() => setTrocando(false)} disabled={ocupado}>Voltar</Botao>
      <Botao onClick={() => void gerar(true)} carregando={ocupado} textoCarregando="Trocando..." disabled={fila?.situacao === 'carregando'}>Trocar endereço</Botao>
    </>
  ) : estado.situacao === 'pronto' && !configurado && ehGestor ? (
    <>
      <Botao variante="outline-primary" onClick={fechar}>Fechar</Botao>
      <Botao onClick={() => void gerar(false)} carregando={ocupado} textoCarregando="Gerando...">Gerar webhook</Botao>
    </>
  ) : (
    <Botao onClick={fechar}>Fechar</Botao>
  );

  return (
    <Modal aberto={agente !== null} aoFechar={fechar} bloqueado={ocupado} tamanho="md" titulo={`Webhook do agente ${agente?.nome ?? ''}`} rodape={rodape}>
      <div ref={foco} tabIndex={-1} style={{ outline: 'none' }}>
        {estado.situacao === 'carregando' && <p className="u-apoio" role="status">Carregando o webhook...</p>}
        {estado.situacao === 'erro' && (
          <div className="u-stack">
            <Alerta tom="danger">{estado.texto}</Alerta>
            {estado.tentar && <div><Botao variante="outline-primary" tamanho="sm" onClick={() => setTentativa((n) => n + 1)}>Tentar de novo</Botao></div>}
          </div>
        )}
        {estado.situacao === 'pronto' && trocando && (
          <div className="u-stack">
            <p><strong>Trocar o endereço do webhook?</strong></p>
            <p>O endereço antigo para de funcionar na hora. Atualize o novo endereço no Uppchannel logo em seguida para não perder conversas.</p>
            <AvisoFila estado={fila} cancelar={cancelarFila} aoMudar={setCancelarFila} ocupado={ocupado} rotulo="Cancelar as mensagens que estão na fila" />
            {erroAcao && <Alerta tom="danger">{erroAcao}</Alerta>}
          </div>
        )}
        {estado.situacao === 'pronto' && !trocando && (
          configurado && estado.dados.caminho ? (
            <div className="u-stack">
              <div>
                <span className="u-label">Endereço do webhook</span>
                <ValorCopiavel valor={enderecoCompleto(estado.dados.caminho)} rotuloAcessivel="Endereço do webhook" mensagem="Endereço copiado." />
              </div>
              <p className="u-apoio">
                Canal: {ROTULO_CANAL[estado.dados.canalTipo] ?? estado.dados.canalTipo}
                {estado.dados.geradoEm && <><br />Gerado em {formatarDataHora(estado.dados.geradoEm)}</>}
              </p>
              {/* Aprovados pelo João em 21/12: os dois passos abaixo. A segunda frase repete o guia (tarefas.ts, "cadastre o endereço no canal"). */}
              {/* PENDENTE (texto para a Upp): em que tela do Uppchannel se cadastra o endereço e quem faz isso (P4). Sem nome de menu até a resposta. */}
              <div>
                <p>Para o agente receber as conversas:</p>
                <ol style={{ margin: 0, paddingLeft: '1.25rem' }}>
                  <li>Copie o endereço do webhook acima.</li>
                  <li>Cadastre o endereço no canal, no Uppchannel.</li>
                </ol>
              </div>
              <Alerta tom="warning" titulo="Não compartilhe este endereço">
                Quem tem este endereço consegue enviar conversas ao agente: não o compartilhe.
              </Alerta>
              {ehGestor && <div><Botao variante="outline-primary" tamanho="sm" onClick={() => { setErroAcao(null); setTrocando(true); }}>Trocar endereço</Botao></div>}
            </div>
          ) : (
            <div className="u-stack">
              <p>É o endereço que o Uppchannel chama quando chega uma mensagem para este agente.</p>
              {ehGestor ? <p className="u-apoio">Este agente ainda não tem webhook. Gere um para receber o endereço.</p> : <p className="u-apoio">Este agente ainda não tem webhook. Peça ao gestor da empresa para gerar.</p>}
              {erroAcao && <Alerta tom="danger">{erroAcao}</Alerta>}
            </div>
          )
        )}
      </div>
    </Modal>
  );
}
