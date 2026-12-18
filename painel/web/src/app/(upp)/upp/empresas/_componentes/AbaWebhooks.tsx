'use client';

import { useEffect, useState } from 'react';
import { Alerta, Botao, CartaoRadio, EstadoErro, EstadoVazio, GrupoRadio, LinkTexto, Modal, ModalConfirmacao, Selo, Tabela, ValorCopiavel, useToast } from '@/componentes';
import { mensagemDeErro } from '@/lib/erros';
import { enderecoCompleto } from '@/lib/enderecoWebhook';
import { formatarDataHora } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import { ROTULO_CANAL } from '../../../../_api/agentes';
import { ambienteApi } from '../../../../_api/ambiente';
import { CANAL_UPPCHANNEL } from '../../../../_api/canal';
import { webhooksApi, type AgenteWebhook, type CanalWebhook, type WebhookGerado } from '../../../../_api/webhooks';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { AvisoFila, type EstadoFila } from '../../../../(app)/agentes/_componentes/AvisoFilaWebhook';
import { MenuAcoes } from '../../../../(app)/agentes/_componentes/MenuAcoes';

type Pedido = { agente: AgenteWebhook; tipo: 'gerar' | 'trocar' | 'revogar' };

/** Endereco do webhook recem-gerado. O caminho tambem aparece na lista depois, entao a janela pode ser fechada a qualquer momento. */
function ModalWebhookPronto({ resultado, nomeAgente, aoFechar }: { resultado: WebhookGerado | null; nomeAgente: string; aoFechar: () => void }) {
  return (
    <Modal
      aberto={resultado !== null}
      aoFechar={aoFechar}
      tamanho="md"
      titulo="Webhook pronto"
      descricao={`Endereço do agente ${nomeAgente}. Copie e cadastre no canal.`}
      rodape={<Botao onClick={aoFechar}>Fechar</Botao>}
    >
      {resultado && (
        <div className="u-stack">
          <div>
            <span className="u-label">Endereço do webhook</span>
            <ValorCopiavel valor={enderecoCompleto(resultado.caminho)} rotuloAcessivel="Endereço do webhook" mensagem="Endereço copiado." />
            <p className="u-help">É o endereço completo: cole no canal como está.</p>
          </div>
          <Alerta tom="warning" titulo="Quem tem este endereço envia conversas ao agente">
            Compartilhe só com quem configura o canal.
          </Alerta>
        </div>
      )}
    </Modal>
  );
}

/** Webhook de cada agente da empresa. So a conta Upp gera, troca e revoga; o cliente so ve se esta configurado. */
export function AbaWebhooks({ tenantId, nomeEmpresa }: { tenantId: string; nomeEmpresa: string }) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const { dados, carregando, erro, recarregar, recarregarSilencioso } = useCarregar((s) => webhooksApi.listar(tenantId, s), [tenantId]);
  const modo = useCarregar((s) => ambienteApi.modoDoAmbiente(s), []);
  const demonstracao = modo.dados === 'demonstracao';

  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [canal, setCanal] = useState<CanalWebhook>(CANAL_UPPCHANNEL);
  const [ocupado, setOcupado] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const [fila, setFila] = useState<EstadoFila | null>(null);
  const [cancelarFila, setCancelarFila] = useState(true);
  const [resultado, setResultado] = useState<{ dados: WebhookGerado; agente: string } | null>(null);
  const itens = dados?.itens ?? [];

  // Ao abrir a confirmacao de troca ou revogacao, busca a fila do agente. Falhar aqui nao impede a acao.
  const alvoFila = pedido && pedido.tipo !== 'gerar' ? pedido.agente.agenteId : null;
  useEffect(() => {
    if (!alvoFila) {
      setFila(null);
      return;
    }
    const ctl = new AbortController();
    setFila({ situacao: 'carregando' });
    setCancelarFila(true);
    webhooksApi
      .fila(tenantId, alvoFila, ctl.signal)
      .then((f) => setFila({ situacao: 'pronta', fila: f }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setFila({ situacao: 'falhou' });
      });
    return () => ctl.abort();
  }, [alvoFila, tenantId, pedido?.tipo]);

  const pendentesNaFila = fila?.situacao === 'pronta' ? fila.fila.pendentes : 0;
  const filaCarregando = fila?.situacao === 'carregando';
  const cancelar = cancelarFila && pendentesNaFila > 0;

  function textoCancelamento(n: number): string {
    return n > 0 ? ` ${n === 1 ? '1 mensagem que aguardava resposta foi cancelada.' : `${n} mensagens que aguardavam resposta foram canceladas.`}` : '';
  }

  function abrir(p: Pedido) {
    setErroAcao(null);
    setCanal(p.agente.canalTipo === 'simulado' ? 'simulado' : CANAL_UPPCHANNEL);
    setPedido(p);
  }

  async function confirmar() {
    if (!pedido) return;
    setOcupado(true);
    setErroAcao(null);
    try {
      if (pedido.tipo === 'revogar') {
        await webhooksApi.revogar(tenantId, pedido.agente.agenteId, cancelar);
        toast.sucesso(`Webhook de ${pedido.agente.nome} revogado. O agente deixou de receber conversas.${cancelar ? ' As mensagens que aguardavam resposta foram canceladas.' : ''}`);
      } else {
        const corpo = pedido.tipo === 'gerar' ? (demonstracao ? { canalTipo: canal } : {}) : cancelar ? { cancelarFila: true } : {};
        const r = await webhooksApi.gerar(tenantId, pedido.agente.agenteId, corpo);
        if (pedido.tipo === 'trocar' && (r.filaCancelada ?? 0) > 0) toast.info(textoCancelamento(r.filaCancelada ?? 0).trim());
        setResultado({ dados: r, agente: pedido.agente.nome });
      }
      setPedido(null);
      recarregarSilencioso();
    } catch (e) {
      if (!tratarErro(e)) setErroAcao(mensagemDeErro(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="u-stack">
      <p className="u-apoio">
        Cada agente de {nomeEmpresa} recebe conversas pelo próprio webhook. A Upp gera, troca e revoga; o gestor da empresa também gera e troca o endereço do próprio agente, mas não revoga.
      </p>
      {erro ? (
        <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar os agentes da empresa." />
      ) : (
        <Tabela
          legenda="Agentes e webhooks"
          carregando={carregando}
          linhas={itens}
          chave={(a) => a.agenteId}
          vazio={<EstadoVazio nivel="tabela" icone="agente" titulo="Nenhum agente nesta empresa" descricao="Quando a empresa criar um agente, ele aparece aqui para você gerar o webhook." />}
          colunas={[
            { id: 'agente', cabecalho: 'Agente', larguraMinima: '12rem', celula: (a) => (<div><strong style={{ fontWeight: 'var(--up-font-weight-medium)', color: 'var(--up-text-heading)' }}>{a.nome}</strong><div className="u-linha-campo__apoio">{a.status}</div><div className="u-linha-campo__apoio"><LinkTexto href={`/upp/empresas/${tenantId}/agentes/${a.agenteId}/conversas`} aria-label={`Ver conversas de ${a.nome}`}>Ver conversas</LinkTexto></div></div>) },
            { id: 'canal', cabecalho: 'Canal', celula: (a) => (a.canalTipo ? (ROTULO_CANAL[a.canalTipo] ?? a.canalTipo) : 'Não definido') },
            {
              id: 'webhook',
              cabecalho: 'Webhook',
              larguraMinima: '14rem',
              celula: (a) =>
                a.webhookConfigurado ? (
                  <div>
                    <Selo status="ativo">Configurado</Selo>
                    {a.caminho && <div className="u-linha-campo__apoio"><code style={{ fontFamily: 'var(--up-font-mono)', fontSize: 'var(--up-font-size-xs)', overflowWrap: 'anywhere' }}>{enderecoCompleto(a.caminho)}</code></div>}
                    {a.geradoEm && <div className="u-linha-campo__apoio">Gerado em {formatarDataHora(a.geradoEm)}</div>}
                  </div>
                ) : (
                  <Selo status="pendente">Não configurado</Selo>
                ),
            },
            {
              id: 'acoes',
              cabecalho: 'Ações',
              rotuloOculto: true,
              alinhamento: 'direita',
              celula: (a) =>
                a.webhookConfigurado ? (
                  <MenuAcoes
                    rotulo={`Ações do webhook de ${a.nome}`}
                    acoes={[
                      { rotulo: 'Trocar caminho', icone: 'recarregar', aoClicar: () => abrir({ agente: a, tipo: 'trocar' }) },
                      { rotulo: 'Revogar webhook', icone: 'lixeira', perigo: true, aoClicar: () => abrir({ agente: a, tipo: 'revogar' }) },
                    ]}
                  />
                ) : (
                  <Botao variante="outline-primary" tamanho="sm" icone="mais" aria-label={`Gerar webhook de ${a.nome}`} onClick={() => abrir({ agente: a, tipo: 'gerar' })}>Gerar webhook</Botao>
                ),
            },
          ]}
        />
      )}

      <Modal
        aberto={pedido?.tipo === 'gerar'}
        aoFechar={() => setPedido(null)}
        bloqueado={ocupado}
        titulo="Gerar webhook"
        descricao={pedido ? `Agente ${pedido.agente.nome}. Você vai receber o endereço do webhook para cadastrar no canal.` : undefined}
        rodape={
          <>
            <Botao variante="secondary" onClick={() => setPedido(null)} disabled={ocupado}>Cancelar</Botao>
            <Botao onClick={confirmar} carregando={ocupado} textoCarregando="Gerando...">Gerar webhook</Botao>
          </>
        }
      >
        <div className="u-stack">
          {erroAcao && <Alerta tom="danger">{erroAcao}</Alerta>}
          {demonstracao ? (
            <GrupoRadio rotulo="Canal do agente" valor={canal} aoMudar={(v) => setCanal(v as CanalWebhook)}>
              <CartaoRadio valor={CANAL_UPPCHANNEL} rotulo="Uppchannel" descricao="Recebe as conversas reais pelo Uppchannel." />
              <CartaoRadio valor="simulado" rotulo="Canal simulado" descricao="Só para demonstração: nenhuma conversa real é atendida." />
            </GrupoRadio>
          ) : (
            <p>O agente passa a receber conversas do Uppchannel por este webhook, depois de publicado.</p>
          )}
        </div>
      </Modal>

      <ModalConfirmacao
        aberto={pedido?.tipo === 'trocar'}
        aoFechar={() => setPedido(null)}
        aoConfirmar={confirmar}
        carregando={ocupado}
        confirmarDesabilitado={filaCarregando}
        erro={erroAcao}
        titulo={`Trocar o caminho do webhook de ${pedido?.agente.nome ?? 'agente'}?`}
        rotuloConfirmar="Trocar caminho"
        descricao={
          <>
            <p>O caminho atual para de funcionar na hora. Cadastre o novo caminho no canal logo em seguida para não perder conversas.</p>
            <AvisoFila estado={fila} cancelar={cancelarFila} aoMudar={setCancelarFila} ocupado={ocupado} />
          </>
        }
      />
      <ModalConfirmacao
        aberto={pedido?.tipo === 'revogar'}
        aoFechar={() => setPedido(null)}
        aoConfirmar={confirmar}
        carregando={ocupado}
        confirmarDesabilitado={filaCarregando}
        erro={erroAcao}
        titulo={`Revogar o webhook de ${pedido?.agente.nome ?? 'agente'}?`}
        rotuloConfirmar="Revogar webhook"
        descricao={
          <>
            <p>O agente deixa de receber conversas agora. Você pode gerar um webhook novo depois.</p>
            <AvisoFila estado={fila} cancelar={cancelarFila} aoMudar={setCancelarFila} ocupado={ocupado} />
          </>
        }
      />
      <ModalWebhookPronto resultado={resultado?.dados ?? null} nomeAgente={resultado?.agente ?? ''} aoFechar={() => setResultado(null)} />
    </div>
  );
}
