'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Alerta, Botao, Cartao, Esqueleto, LinkTexto, Paginacao, Selo } from '@/componentes';
import { mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { agentesApi, type ItemAgente } from '../../_api/agentes';
import { integracaoApi, type IntegracaoCliente, type TesteDaLigacao } from '../../_api/integracao';
import { useSessao } from '../../_sessao/ProvedorSessao';
import { ModalWebhookAgente } from '../agentes/_componentes/ModalWebhookAgente';

const POR_PAGINA = 10;
const LOTE = 100;

/** Todos os agentes publicados (a API entrega até 100 por vez), com os que faltam ligar primeiro: numa lista longa, eles não ficam na última página. */
async function agentesPublicados(sinal: AbortSignal): Promise<ItemAgente[]> {
  const itens: ItemAgente[] = [];
  for (let pagina = 1; ; pagina++) {
    const r = await agentesApi.listar({ estado: 'PUBLICADO', pagina, porPagina: LOTE }, sinal);
    itens.push(...r.itens);
    if (r.itens.length < LOTE || itens.length >= r.total) break;
  }
  return [...itens.filter((a) => !a.canal.configurado), ...itens.filter((a) => a.canal.configurado)];
}

function Sentido({ titulo, selo, children }: { titulo: string; selo?: ReactNode; children: ReactNode }) {
  return (
    <section className="u-ligado__sentido">
      <div className="u-row">
        <h3 className="u-ligado__titulo">{titulo}</h3>
        {selo}
      </div>
      {children}
    </section>
  );
}

function EnviarRespostas({ uppchannel, ehGestor }: { uppchannel: IntegracaoCliente['uppchannel']; ehGestor: boolean }) {
  const { tratarErro } = useSessao();
  const [testando, setTestando] = useState(false);
  const [teste, setTeste] = useState<TesteDaLigacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // Chave trocada ou removida: o resultado de antes não vale mais.
  useEffect(() => {
    setTeste(null);
    setErro(null);
  }, [uppchannel]);

  async function testar() {
    setTestando(true);
    setTeste(null);
    setErro(null);
    try {
      setTeste(await integracaoApi.testar());
    } catch (e) {
      if (!tratarErro(e)) setErro(mensagemDeErro(e));
    } finally {
      setTestando(false);
    }
  }

  return (
    <Sentido titulo="Enviar respostas" selo={uppchannel.configurada ? <Selo status="concluido">Chave de acesso guardada</Selo> : <Selo status="pendente">Falta a chave de acesso</Selo>}>
      {!uppchannel.configurada && (
        <p className="u-apoio">Sem a chave, as respostas dos agentes não chegam aos seus clientes. {ehGestor ? 'Guarde a chave no quadro abaixo.' : 'Peça ao gestor da empresa para guardar a chave.'}</p>
      )}
      {uppchannel.configurada && ehGestor && (
        <div>
          <Botao variante="outline-primary" tamanho="sm" onClick={() => void testar()} carregando={testando} textoCarregando="Testando...">Testar ligação</Botao>
        </div>
      )}
      {teste && <Alerta tom={teste.resultado === 'FUNCIONOU' ? 'success' : teste.resultado === 'RECUSADA' ? 'danger' : 'warning'}>{teste.mensagem}</Alerta>}
      {erro && <Alerta tom="warning">{erro}</Alerta>}
    </Sentido>
  );
}

function ReceberMensagens({ ehGestor }: { ehGestor: boolean }) {
  const lista = useCarregar(agentesPublicados, []);
  const [pagina, setPagina] = useState(1);
  const [aberto, setAberto] = useState<ItemAgente | null>(null);
  const itens = lista.dados ?? [];
  const faltam = itens.filter((a) => !a.canal.configurado).length;
  const paginas = Math.max(1, Math.ceil(itens.length / POR_PAGINA));
  const atual = Math.min(pagina, paginas);

  return (
    <Sentido titulo="Receber mensagens">
      {lista.carregando ? (
        <div role="status"><span className="u-sr-only">Carregando os agentes publicados</span><Esqueleto /></div>
      ) : lista.erro ? (
        <Alerta tom="warning" acao={<Botao variante="outline-primary" tamanho="sm" onClick={lista.recarregar} carregando={lista.recarregando}>Tentar de novo</Botao>}>Não foi possível carregar os agentes publicados.</Alerta>
      ) : itens.length === 0 ? (
        <p className="u-apoio">Nenhum agente publicado. Só um agente publicado recebe mensagens. <LinkTexto href="/agentes">Abrir Agentes</LinkTexto></p>
      ) : (
        <>
          {faltam > 0 && !ehGestor && <p className="u-apoio">Peça ao gestor da empresa para ligar o que falta.</p>}
          {itens.length > POR_PAGINA && <p className="u-apoio">{faltam === 0 ? `Os ${itens.length} agentes publicados estão prontos.` : `${faltam === 1 ? 'Falta ligar 1' : `Faltam ligar ${faltam}`} de ${itens.length} agentes publicados.`}</p>}
          <ul className="u-ligado__lista">
            {itens.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA).map((a) => (
              <li key={a.id} className="u-ligado__agente">
                <span className="u-ligado__nome">{a.nome}</span>
                {a.canal.configurado ? <Selo status="concluido">Pronto para receber mensagens</Selo> : <Selo status="pendente">Falta ligar ao Uppchannel</Selo>}
                {/* O mesmo botão nos dois estados: ao fechar a janela, o foco volta para ele. */}
                {ehGestor && (
                  <Botao variante={a.canal.configurado ? 'ghost' : 'outline-primary'} tamanho="sm" aria-label={`${a.canal.configurado ? 'Ver endereço' : 'Gerar endereço de ligação'}: ${a.nome}`} onClick={() => setAberto(a)}>
                    {a.canal.configurado ? 'Ver endereço' : 'Gerar endereço de ligação'}
                  </Botao>
                )}
              </li>
            ))}
          </ul>
          {paginas > 1 && <Paginacao pagina={atual} totalPaginas={paginas} aoMudar={setPagina} />}
        </>
      )}
      <ModalWebhookAgente agente={aberto} aoFechar={() => setAberto(null)} aoAlterado={() => lista.setDados((l) => l && l.map((a) => (a.id === aberto?.id ? { ...a, canal: { ...a.canal, configurado: true } } : a)))} />
    </Sentido>
  );
}

/** Quadro do topo da Integração (E7.2): os dois sentidos da ligação. Quem só lê vê a situação, sem os botões. */
export function OQueEstaLigado({ uppchannel }: { uppchannel: IntegracaoCliente['uppchannel'] }) {
  const ehGestor = useSessao().sessao.papel === 'CLIENTE_GESTOR';
  return (
    <Cartao titulo="O que está ligado" className="u-espaco-abaixo">
      <div className="u-ligado">
        <EnviarRespostas uppchannel={uppchannel} ehGestor={ehGestor} />
        <ReceberMensagens ehGestor={ehGestor} />
      </div>
    </Cartao>
  );
}
