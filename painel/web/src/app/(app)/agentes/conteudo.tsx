'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AbasPilula, Alerta, Botao, BotaoLink, Busca, CabecalhoPagina, Esqueleto, EstadoErro, EstadoSemPermissao, EstadoVazio, Icone, ModalConfirmacao, Pagina, Paginacao, Selo, textoContador, useToast } from '@/componentes';
import { mensagemDeErro } from '@/lib/erros';
import { formatarData } from '@/lib/formatar';
import { useAtrasado, useCarregar } from '@/lib/usarCarregar';
import { useSessao } from '../../_sessao/ProvedorSessao';
import { ROTULO_CANAL, ROTULO_FILTRO, type FiltroEstado, type ItemAgente } from '../../_api/agentes';
import { useAmbienteAgentes } from './_componentes/ambiente';
import { textosDeArquivar } from './_componentes/arquivar';
import { MenuAcoes } from './_componentes/MenuAcoes';
import { ModalDuplicar } from './_componentes/ModalDuplicar';
import { ModalCatalogo } from './_componentes/ModalCatalogo';
import { ModalWebhookAgente } from './_componentes/ModalWebhookAgente';
import { SeloEstado } from './_componentes/SeloEstado';
import { TEXTOS_SEM_TOKEN, textoDoToken, useSemTokenUppchannel } from './_componentes/usarSemTokenUppchannel';

/** Publicado (não arquivado) numa empresa sem o token do Uppchannel: o agente responde, mas a resposta não é enviada. */
const respostaNaoChega = (a: ItemAgente, semToken: boolean) => semToken && a.versaoPublicada !== null && a.estado !== 'ARQUIVADO';

// Lista do cliente (E7.1). "Falta ligar ao Uppchannel" e "Ligar ao Uppchannel" vieram no pedido do João de 22/12.
// Os textos da chave de acesso são os de TEXTOS_SEM_TOKEN com o nome novo. Aprovado pelo João em 22/12, 08h58 (textos-para-aprovar.md, seção 34).
const TEXTOS_CLIENTE = {
  faltaLigar: 'Falta ligar ao Uppchannel',
  ligar: 'Ligar ao Uppchannel',
  faltaChave: 'As respostas não chegam: falta a chave de acesso do Uppchannel.',
  faltaChaveCorpo: 'Falta guardar a chave de acesso do Uppchannel em Integração. Sem ela, o agente não consegue enviar as respostas nas conversas reais.',
} as const;

const FILTROS: FiltroEstado[] = ['ATIVOS', 'RASCUNHO', 'PUBLICADO', 'ARQUIVADO', 'TODOS'];
const POR_PAGINA = 12;

function CartaoAgente({ agente, semAcesso, semToken, podeVerWebhook, aoWebhook, aoDuplicar, aoArquivar, aoRestaurar }: { agente: ItemAgente; semAcesso: boolean; semToken: boolean; podeVerWebhook: boolean; aoWebhook: (a: ItemAgente) => void; aoDuplicar: (a: ItemAgente) => void; aoArquivar: (a: ItemAgente) => void; aoRestaurar: (a: ItemAgente) => void }) {
  const { raiz, empresa } = useAmbienteAgentes();
  // Na Área da Upp a lista fica dentro da aba, que já tem título.
  const Titulo = empresa ? 'h3' : 'h2';
  const arquivado = agente.estado === 'ARQUIVADO';
  // Com o acesso da empresa desligado, a API recusa duplicar e reativar; arquivar continua valendo.
  const acoes = [
    { rotulo: 'Abrir', icone: 'editar' as const, href: `${raiz}/${agente.id}` },
    { rotulo: 'Histórico de versões', icone: 'relogio' as const, href: `${raiz}/${agente.id}/versoes` },
    ...(podeVerWebhook ? [{ rotulo: empresa ? 'Webhook' : TEXTOS_CLIENTE.ligar, icone: 'agente' as const, aoClicar: () => aoWebhook(agente) }] : []),
    ...(!arquivado ? [{ rotulo: 'Duplicar', icone: 'copiar' as const, aoClicar: () => aoDuplicar(agente), desabilitada: semAcesso }] : []),
    ...(!arquivado ? [{ rotulo: 'Arquivar', icone: 'caixa' as const, aoClicar: () => aoArquivar(agente), perigo: true }] : []),
    ...(arquivado ? [{ rotulo: empresa ? 'Reativar' : 'Restaurar', icone: 'recarregar' as const, aoClicar: () => aoRestaurar(agente), desabilitada: semAcesso }] : []),
  ];
  return (
    <article className={arquivado ? 'u-item-card u-item-card--arquivado' : 'u-item-card'}>
      <div className="u-item-card__topo">
        <Titulo className="u-item-card__titulo">
          <Link href={`${raiz}/${agente.id}`}>{agente.nome}</Link>
        </Titulo>
        <div className="u-agente-menu-topo">
          <MenuAcoes rotulo={`Ações do agente ${agente.nome}`} acoes={acoes} />
        </div>
      </div>
      <div className="u-row">
        <SeloEstado estado={agente.estado} />
        <Selo>{agente.perfil.nome}</Selo>
        {/* O cartão do cliente fica só com nome, modelo, situação e o que pede ação; o resto é da lista da Upp. */}
        {/* Rótulo da lista única da API (TOM-4): "Tom" + o rótulo em minúsculas, como era a cópia do web. */}
        {empresa && agente.tomRotulo && <Selo>{`Tom ${agente.tomRotulo.toLocaleLowerCase('pt-BR')}`}</Selo>}
      </div>
      {empresa ? <DetalhesParaUpp agente={agente} semToken={semToken} /> : <AvisosDoCliente agente={agente} semToken={semToken} />}
      {agente.estado === 'PUBLICADO_COM_ALTERACOES' && <p className="u-agente-aviso-card">Há alterações que ainda não foram publicadas.</p>}
    </article>
  );
}

/** Só o que falta para o agente atender de verdade. Agente arquivado não atende: não pede nada. */
function AvisosDoCliente({ agente, semToken }: { agente: ItemAgente; semToken: boolean }) {
  const { rotaIntegracao } = useAmbienteAgentes();
  return (
    <>
      {agente.estado !== 'ARQUIVADO' && !agente.canal.configurado && <p className="u-agente-aviso-card">{TEXTOS_CLIENTE.faltaLigar}</p>}
      {respostaNaoChega(agente, semToken) && (
        <p className="u-agente-aviso-card u-agente-aviso-card--link">
          {TEXTOS_CLIENTE.faltaChave} {rotaIntegracao && <Link href={rotaIntegracao}>{TEXTOS_SEM_TOKEN.link}</Link>}
        </p>
      )}
    </>
  );
}

function DetalhesParaUpp({ agente, semToken }: { agente: ItemAgente; semToken: boolean }) {
  const { rotaIntegracao } = useAmbienteAgentes();
  return (
    <>
      <p className="u-item-card__desc">{agente.resumo || 'Sem descrição.'}</p>
      <div className="u-item-card__meta">
        {agente.versaoPublicada ? (
          <span>
            <Icone nome="sucesso" />
            Versão {agente.versaoPublicada.numero} publicada em {formatarData(agente.versaoPublicada.publicadaEm)}
          </span>
        ) : (
          <span>
            <Icone nome="editar" />
            Ainda não publicado
          </span>
        )}
        <span>
          <Icone nome="agente" />
          {agente.canal.configurado ? `Webhook ativo (${ROTULO_CANAL[agente.canal.tipo] ?? agente.canal.tipo})` : 'Webhook ainda não gerado'}
        </span>
        {/* Junto da situação do webhook: o webhook traz a mensagem, o token leva a resposta de volta. */}
        {respostaNaoChega(agente, semToken) && (
          <span className="u-agente-aviso-card u-agente-aviso-card--link">
            {TEXTOS_SEM_TOKEN.cartao} {rotaIntegracao && <Link href={rotaIntegracao}>{TEXTOS_SEM_TOKEN.link}</Link>}
          </span>
        )}
        <span>Atualizado em {formatarData(agente.atualizadoEm)}</span>
      </div>
    </>
  );
}

function EsqueletoCartoes() {
  return (
    <div className="u-cards-grid" role="status" aria-live="polite">
      <span className="u-sr-only">Carregando agentes</span>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="u-item-card" aria-hidden="true">
          <Esqueleto largura="70%" altura="1.25rem" />
          <Esqueleto largura="8rem" altura="1.5rem" forma="pilula" />
          <Esqueleto />
          <Esqueleto largura="60%" />
        </div>
      ))}
    </div>
  );
}

export function ConteudoAgentes() {
  const router = useRouter();
  const toast = useToast();
  const { sessao, tratarErro } = useSessao();
  const [busca, setBusca] = useState('');
  const [estado, setEstado] = useState<FiltroEstado>('ATIVOS');
  const [pagina, setPagina] = useState(1);
  const [novo, setNovo] = useState(false);
  const [duplicando, setDuplicando] = useState<ItemAgente | null>(null);
  const [arquivando, setArquivando] = useState<ItemAgente | null>(null);
  const [restaurando, setRestaurando] = useState<ItemAgente | null>(null);
  const [verWebhook, setVerWebhook] = useState<ItemAgente | null>(null);
  const [acaoCarregando, setAcaoCarregando] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const buscaAtrasada = useAtrasado(busca.trim());
  const { api, raiz, rotaIntegracao, empresaId, empresa } = useAmbienteAgentes();
  // O gestor da empresa ve o endereco do webhook aqui; o administrador da Upp, na aba Webhooks da empresa.
  const podeVerWebhook = sessao.papel === 'CLIENTE_GESTOR';
  const chaveFiltro = empresa ? `agentes.filtro.${empresa.id}` : 'agentes.filtro';

  const lista = useCarregar((s) => api.listar({ busca: buscaAtrasada, estado, pagina, porPagina: POR_PAGINA }, s), [buscaAtrasada, estado, pagina, empresaId]);
  const acessoCarga = useCarregar((s) => api.acesso(s), [empresaId]);
  // Token do Uppchannel da empresa: a mesma leitura da etapa Habilidades. Se falhar, a lista segue sem o aviso.
  const semToken = useSemTokenUppchannel(empresaId);

  // Voltar do editor para a lista mantem a busca e o filtro de antes (so durante a sessao do navegador).
  const [restaurado, setRestaurado] = useState(false);
  useEffect(() => {
    try {
      const salvo = JSON.parse(window.sessionStorage.getItem(chaveFiltro) ?? 'null') as { busca?: string; estado?: FiltroEstado } | null;
      if (salvo?.busca) setBusca(salvo.busca);
      if (salvo?.estado) setEstado(salvo.estado);
    } catch {
      /* armazenamento indisponivel: segue sem lembrar */
    }
    setRestaurado(true);
  }, [chaveFiltro]);
  useEffect(() => {
    if (!restaurado) return;
    try {
      window.sessionStorage.setItem(chaveFiltro, JSON.stringify({ busca, estado }));
    } catch {
      /* idem */
    }
  }, [busca, estado, restaurado, chaveFiltro]);

  useEffect(() => setPagina(1), [buscaAtrasada, estado]);

  const acesso = acessoCarga.dados;
  const itens = lista.dados?.itens ?? [];
  const total = lista.dados?.total ?? 0;
  const filtrando = Boolean(buscaAtrasada) || estado !== 'ATIVOS';
  const semAcesso = acesso ? !acesso.acessoHabilitado : false;
  // Sem limite de agentes (18/12): so o acesso liberado pela Upp decide.
  const podeCriar = !semAcesso;

  function atualizarTudo() {
    lista.recarregarSilencioso();
    acessoCarga.recarregarSilencioso();
  }

  async function alternarArquivamento(alvo: ItemAgente, restaurar: boolean) {
    setAcaoCarregando(true);
    setErroAcao(null);
    try {
      if (restaurar) await api.restaurar(alvo.id);
      else await api.arquivar(alvo.id);
      toast.sucesso(textosDeArquivar(alvo, restaurar, empresa?.nome ?? null).sucesso);
      setArquivando(null);
      setRestaurando(null);
      atualizarTudo();
    } catch (e) {
      if (!tratarErro(e)) setErroAcao(mensagemDeErro(e));
    } finally {
      setAcaoCarregando(false);
    }
  }

  const botaoNovo = (
    <Botao icone="mais" onClick={() => setNovo(true)} disabled={!podeCriar}>
      {empresa ? 'Novo agente' : 'Escolher no catálogo'}
    </Botao>
  );

  const conteudo = (
    <>
      <div className="u-toolbar">
        <div className="u-toolbar__busca">
          <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar agentes pelo nome" placeholder="Buscar agentes pelo nome" />
        </div>
        <AbasPilula rotulo="Filtrar por estado" ativa={estado} aoMudar={setEstado} itens={FILTROS.map((f) => ({ id: f, rotulo: ROTULO_FILTRO[f] }))} />
      </div>

      {lista.carregando ? (
        <EsqueletoCartoes />
      ) : lista.erro ? (
        <EstadoErro mensagem="Não foi possível carregar os agentes. Verifique sua conexão e tente de novo." aoTentarDeNovo={lista.recarregar} tentando={lista.recarregando} />
      ) : itens.length === 0 ? (
        filtrando ? (
          <EstadoVazio
            icone="busca"
            titulo="Nenhum agente encontrado"
            descricao="Nenhum agente combina com a busca ou com o filtro escolhido."
            acao={<Botao variante="outline-primary" onClick={() => { setBusca(''); setEstado('ATIVOS'); }}>Limpar filtros</Botao>}
          />
        ) : (
          <EstadoVazio
            icone="agente"
            titulo={empresa ? 'Este cliente ainda não tem nenhum agente' : 'Você ainda não criou nenhum agente'}
            descricao="Escolha um agente no catálogo, dê um nome e personalize. Ele só atende clientes depois de publicado."
            acao={podeCriar ? botaoNovo : undefined}
          />
        )
      ) : (
        <>
          {itens.some((a) => respostaNaoChega(a, semToken)) && (
            <Alerta tom="warning" className="u-agente-espaco" titulo={TEXTOS_SEM_TOKEN.tituloLista} acao={rotaIntegracao ? <BotaoLink href={rotaIntegracao} variante="outline-primary" tamanho="sm">{TEXTOS_SEM_TOKEN.link}</BotaoLink> : undefined}>
              {empresa ? textoDoToken(TEXTOS_SEM_TOKEN.corpo, true) : TEXTOS_CLIENTE.faltaChaveCorpo}
            </Alerta>
          )}
          <div className="u-cards-grid">
            {itens.map((a) => (
              <CartaoAgente key={a.id} agente={a} semAcesso={semAcesso} semToken={semToken} podeVerWebhook={podeVerWebhook} aoWebhook={setVerWebhook} aoDuplicar={(x) => setDuplicando(x)} aoArquivar={(x) => { setErroAcao(null); setArquivando(x); }} aoRestaurar={(x) => { setErroAcao(null); setRestaurando(x); }} />
            ))}
          </div>
          {total > POR_PAGINA && <Paginacao pagina={pagina} totalPaginas={Math.ceil(total / POR_PAGINA)} aoMudar={setPagina} />}
        </>
      )}
    </>
  );

  const alvo = arquivando ?? restaurando;
  const textos = textosDeArquivar(alvo ?? { nome: '', versaoPublicada: null }, restaurando !== null, empresa?.nome ?? null);
  const modais = (
    <>
      <ModalCatalogo aberto={novo} aoFechar={() => setNovo(false)} aoCriado={(a) => { setNovo(false); lista.recarregarSilencioso(); router.push(`${raiz}/${a.id}`); }} />
      <ModalWebhookAgente agente={verWebhook} aoFechar={() => setVerWebhook(null)} aoAlterado={atualizarTudo} />
      <ModalDuplicar agente={duplicando} aoFechar={() => setDuplicando(null)} aoDuplicado={(id) => { setDuplicando(null); router.push(`${raiz}/${id}`); }} />
      <ModalConfirmacao
        aberto={alvo !== null}
        aoFechar={() => { setArquivando(null); setRestaurando(null); }}
        aoConfirmar={() => alvo && alternarArquivamento(alvo, restaurando !== null)}
        carregando={acaoCarregando}
        erro={erroAcao}
        destrutivo={restaurando === null}
        titulo={textos.titulo}
        rotuloConfirmar={textos.rotuloConfirmar}
        descricao={textos.descricao}
      />
    </>
  );

  // Na Área da Upp, a lista é uma aba da empresa: o cabeçalho da página é o da empresa. Textos aprovados pelo João em 21/12.
  if (empresa) {
    return (
      <section aria-labelledby="agentes-da-empresa">
        <div className="u-row u-espaco-abaixo" style={{ justifyContent: 'space-between' }}>
          <h2 id="agentes-da-empresa">Agentes</h2>
          {botaoNovo}
        </div>
        {semAcesso && (
          <Alerta tom="warning" className="u-agente-espaco" titulo={`O acesso do cliente ${empresa.nome} está desligado`}>
            Os agentes continuam na lista, mas não dá para criar, duplicar, reativar nem publicar. Um administrador da Upp libera na aba Acesso.
          </Alerta>
        )}
        {conteudo}
        {modais}
      </section>
    );
  }
  return (
    <Pagina>
      <CabecalhoPagina
        titulo="Agentes"
        contador={lista.dados ? textoContador(total, 'agente', 'agentes') : undefined}
        descricao="Escolha, personalize e publique os agentes que atendem os clientes da sua empresa."
        acaoPrimaria={botaoNovo}
        aoRecarregar={atualizarTudo}
        recarregando={lista.recarregando || acessoCarga.recarregando}
      />

      {semAcesso ? (
        <EstadoSemPermissao
          titulo="O acesso aos agentes ainda não foi liberado"
          mensagem="A sua empresa ainda não está habilitada para criar agentes. Fale com a Upp para liberar o acesso."
        />
      ) : (
        conteudo
      )}
      {modais}
    </Pagina>
  );
}
