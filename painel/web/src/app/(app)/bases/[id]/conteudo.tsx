'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Abas, Alerta, Botao, BotaoLink, CabecalhoPagina, Cartao, EsqueletoPagina, EstadoErro, EstadoVazio, Icone, ModalConfirmacao, Pagina, Selo, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { formatarBytes, formatarData } from '@/lib/formatar';
import { abrirTempoRealSeguro } from '@/lib/tempoRealSeguro';
import { useCarregar } from '@/lib/usarCarregar';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { ROTULO_TIPO_BASE, type DetalheBase, type ItemBase, type StatusItem } from '../../../_api/bases';
import { useAmbienteBases } from '../_componentes/ambiente';
import { produtosNaBaseApi } from '../../../_api/produtos-na-base';
import { AgentesAfetadosAoArquivar, AgentesDaBase } from '../_componentes/AgentesDaBase';
import { CartaoCardEmFoco, useCardDoAgente, useVincularQuandoPronta } from '../_componentes/CardEmFoco';
import { GavetaTexto } from '../_componentes/GavetaTexto';
import { Historico } from '../_componentes/Historico';
import { ImpactoDaBase } from '../_componentes/ImpactoDaBase';
import { ModalDadosBase } from '../_componentes/ModalDadosBase';
import { GavetaFaq, ModalDocumento, ModalFaq, ModalLink } from '../_componentes/ModaisItem';
import { SeloDisponibilidade } from '../_componentes/rotulos';
import { TabelaItens } from '../_componentes/TabelaItens';
import { TestarBase } from '../_componentes/TestarBase';
import { useAcompanharItens } from '../_componentes/useAcompanharItens';

type Aba = 'itens' | 'historico' | 'testar';

/** A tela de uma base. Na Área da Upp, `AmbienteBasesDaEmpresa` fica em volta e diz a empresa, as rotas e os endereços. */
export function ConteudoBase() {
  const { api, raiz, empresa } = useAmbienteBases();
  const naUpp = empresa !== null;
  // Na Área da Upp, `[id]` é a empresa e a base vem em `[baseId]`.
  const parametros = useParams<{ id: string; baseId?: string }>();
  const id = parametros.baseId ?? parametros.id;
  // Aberta a partir de um card do agente (E3.1): o que for adicionado fica marcado nesse card.
  const busca = useSearchParams();
  const emFoco = useCardDoAgente(busca.get('agente'), busca.get('card'));
  const cardDoItem = emFoco.card ? { id: emFoco.card.id, titulo: emFoco.card.titulo } : null;
  const tituloDoCard = (cardId: string | null | undefined) => (cardId ? emFoco.cards.find((c) => c.id === cardId)?.titulo : undefined);
  const { sessao, tratarErro, marcarExpirada } = useSessao();
  const toast = useToast();
  const consultas = useRef(0);
  const { dados: base, setDados, carregando, erro, recarregar, recarregarSilencioso } = useCarregar(async (s) => {
    consultas.current += 1;
    try {
      return await api.obter(id, s);
    } finally {
      consultas.current -= 1;
    }
  }, [id, api]);
  const vinculoDoCard = useVincularQuandoPronta(base, emFoco);
  // Só a conta cliente lê o próprio estado. Sem a resposta, a tela fica como a de qualquer base, e a API recusa o que não pode.
  const ehCliente = sessao.papel === 'CLIENTE_GESTOR';
  const produtos = useCarregar((s) => (ehCliente ? produtosNaBaseApi.atual(s) : Promise.resolve(null)), [sessao.conta.id, ehCliente]).dados;
  const textoCopiado = produtos && produtos.estado !== 'ORIGEM' && produtos.baseId === id ? { itemLogicoId: produtos.itemLogicoId, congelado: produtos.estado === 'COPIADO' } : undefined;
  const [aba, setAba] = useState<Aba>('itens');
  // O teste fica montado depois da primeira abertura (a conversa não some ao trocar de aba), mas nada é carregado antes dela.
  const [testarAberta, setTestarAberta] = useState(false);
  const [modal, setModal] = useState<null | 'documento' | 'link' | 'faq' | 'dados'>(null);
  const [editando, setEditando] = useState<ItemBase | null>(null);
  const [arquivandoItem, setArquivandoItem] = useState<ItemBase | null>(null);
  const [confirmaBase, setConfirmaBase] = useState(false);
  const [acaoCarregando, setAcaoCarregando] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const [tentandoId, setTentandoId] = useState<string | null>(null);
  const [conexaoCaiu, setConexaoCaiu] = useState(false);

  // A Upp não recebe os eventos da empresa: pergunta de novo enquanto há item processando.
  useAcompanharItens(naUpp, base?.itens, () => {
    if (consultas.current === 0) recarregarSilencioso();
  });

  // Tempo real (só o cliente): o item muda de status sem recarregar. Uma conexao por pagina, fechada ao sair.
  const temporizador = useRef<number | undefined>(undefined);
  const recarregarRef = useRef(recarregar);
  const silenciosoRef = useRef(recarregarSilencioso);
  recarregarRef.current = recarregar;
  silenciosoRef.current = recarregarSilencioso;
  useEffect(() => {
    if (naUpp) return;
    const fechar = abrirTempoRealSeguro(
      {
        'item.status': (d) => {
          if (d.baseId !== id) return;
          setDados((atual) =>
            atual ? { ...atual, itens: atual.itens.map((i) => (i.id === d.itemId ? { ...i, status: d.status as StatusItem, erro: (d.erro as string | null) ?? null } : i)) } : atual,
          );
          window.clearTimeout(temporizador.current);
          temporizador.current = window.setTimeout(() => silenciosoRef.current(), 400);
        },
      },
      marcarExpirada,
      {
        aoPerderConexao: () => setConexaoCaiu(true),
        aoReconectar: () => {
          setConexaoCaiu(false);
          recarregarRef.current();
        },
      },
    );
    return () => {
      window.clearTimeout(temporizador.current);
      fechar();
    };
  }, [id, naUpp, setDados, marcarExpirada]);

  // Na Área da Upp, a aba do navegador diz a base e de qual cliente ela é.
  const nomeBase = base?.nome;
  useEffect(() => {
    if (empresa && nomeBase) document.title = `${nomeBase} · ${empresa.nome} · Personalizador`;
  }, [empresa, nomeBase]);

  const aplicar = useCallback((novo: DetalheBase) => setDados((a) => (a ? { ...a, ...novo } : novo)), [setDados]);

  if (carregando) return <EsqueletoPagina rotulo="Carregando a base" />;
  // Na Upp, uma consulta que falha vira aviso: a tela fica aberta, com o que a pessoa estiver digitando.
  if (!base || (erro && !naUpp)) {
    const naoExiste = erro instanceof ErroApi && (erro.status === 404 || erro.codigo === 'BASE_NAO_ENCONTRADA');
    return (
      <Pagina>
        {naoExiste ? (
          <EstadoVazio icone="livro" titulo="Base não encontrada" descricao="Ela pode ter sido removida ou o endereço está incorreto." acao={<BotaoLink href={raiz} variante="outline-primary">Voltar para as bases</BotaoLink>} />
        ) : (
          <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar esta base. Verifique sua conexão e tente de novo." />
        )}
      </Pagina>
    );
  }

  const somenteLeitura = base.arquivada;
  const itens = base.itens;

  async function alternarArquivamento() {
    if (!base) return;
    setAcaoCarregando(true);
    setErroAcao(null);
    try {
      const r = base.arquivada ? await api.restaurar(base.id) : await api.arquivar(base.id);
      aplicar(r);
      setConfirmaBase(false);
      toast.sucesso(r.arquivada ? 'Base arquivada. O conteúdo e o histórico foram preservados.' : 'Base restaurada. Ela voltou ao catálogo.');
    } catch (e) {
      if (!tratarErro(e)) setErroAcao(mensagemDeErro(e));
    } finally {
      setAcaoCarregando(false);
    }
  }

  async function arquivarItem() {
    if (!base || !arquivandoItem) return;
    setAcaoCarregando(true);
    setErroAcao(null);
    try {
      await api.arquivarItem(base.id, arquivandoItem.id);
      setDados((a) => (a ? { ...a, itens: a.itens.filter((i) => i.id !== arquivandoItem.id) } : a));
      recarregarSilencioso();
      setArquivandoItem(null);
      toast.sucesso('Item arquivado. Uma nova revisão foi criada sem ele.');
    } catch (e) {
      if (!tratarErro(e)) setErroAcao(mensagemDeErro(e));
    } finally {
      setAcaoCarregando(false);
    }
  }

  async function tentarDeNovo(item: ItemBase) {
    if (!base) return;
    setTentandoId(item.id);
    try {
      const r = await api.tentarDeNovo(base.id, item.id);
      setDados((a) => (a ? { ...a, itens: a.itens.map((i) => (i.id === item.id ? r.item : i)) } : a));
      recarregarSilencioso();
      toast.info('Reenviamos o item para processamento.');
    } catch (e) {
      if (!tratarErro(e)) toast.erro(mensagemDeErro(e));
    } finally {
      setTentandoId(null);
    }
  }

  function aposAdicionar(item: ItemBase) {
    setModal(null);
    setDados((a) => (a ? { ...a, itens: [item, ...a.itens.filter((i) => i.id !== item.id)] } : a));
    recarregarSilencioso();
  }

  function aposEditar(novo: ItemBase, anteriorId: string | null) {
    setEditando(null);
    setDados((a) => (a ? { ...a, itens: anteriorId ? a.itens.map((i) => (i.id === anteriorId ? novo : i)) : [novo, ...a.itens] } : a));
    recarregarSilencioso();
  }

  const acoes = (
    <>
      <Botao variante="secondary" icone="editar" onClick={() => setModal('dados')} disabled={base.arquivada}>Editar dados</Botao>
      {base.arquivada ? (
        <Botao variante="outline-primary" icone="recarregar" carregando={acaoCarregando} textoCarregando="Restaurando..." onClick={alternarArquivamento}>Restaurar base</Botao>
      ) : (
        <Botao variante="outline-primary" icone="caixa" onClick={() => { setErroAcao(null); setConfirmaBase(true); }}>Arquivar base</Botao>
      )}
    </>
  );

  // Testam o gestor do cliente e a equipe Upp na empresa aberta (DEV-361); o leitor leva 403.
  const podeTestar = ehCliente || naUpp;
  const abaAtiva: Aba = aba === 'testar' && !podeTestar ? 'itens' : aba;
  const testarVisivel = podeTestar && abaAtiva === 'testar';
  const quantidade = itens.length === 1 ? '1 item' : `${itens.length} itens`;

  return (
    <Pagina>
      <Link href={raiz} className="u-link u-voltar"><Icone nome="chevron-esquerda" />Bases de conhecimento</Link>
      <CabecalhoPagina titulo={base.nome} descricao={base.descricao || undefined} acoesSecundarias={acoes} />
      <div className="u-row" style={{ marginBottom: 'var(--up-space-4)' }}>
        <SeloDisponibilidade valor={base.disponibilidade} />
        <Selo>{ROTULO_TIPO_BASE[base.tipo]}</Selo>
        <Selo status="info">{base.numeroRevisao === null ? 'Sem revisão ainda' : `Revisão atual: ${base.numeroRevisao}`}</Selo>
        <span className="u-apoio">{quantidade}, {formatarBytes(base.tamanhoBytes)}. Criada em {formatarData(base.criadoEm)}.</span>
      </div>

      <div className="u-stack" style={{ marginBottom: 'var(--up-space-6)' }}>
        {base.arquivada && (
          <Alerta tom="warning" titulo="Esta base está arquivada" acao={<Botao variante="outline-primary" tamanho="sm" onClick={alternarArquivamento} carregando={acaoCarregando} textoCarregando="Restaurando...">Restaurar base</Botao>}>
            Ela está somente para leitura e não pode ser vinculada a novos agentes. Agentes que usam esta base deixam de poder ser publicados com ela. O conteúdo e o histórico estão preservados.
          </Alerta>
        )}
        {erro && (
          <Alerta tom="warning" acao={<Botao variante="outline-primary" tamanho="sm" icone="recarregar" onClick={recarregarSilencioso}>Tentar de novo</Botao>}>
            Não foi possível atualizar a situação dos documentos.
          </Alerta>
        )}
        {conexaoCaiu && <Alerta tom="warning">A atualização automática do status foi interrompida. Estamos tentando reconectar.</Alerta>}
        <Alerta tom="info">
          Cada alteração cria uma nova revisão da base. Agentes já publicados continuam usando a revisão que tinham até serem publicados de novo.
        </Alerta>
        {/* Relê quando a base muda de revisão, é arquivada ou restaurada, ou entra sozinha no agente do card. */}
        <AgentesDaBase baseId={base.id} arquivada={base.arquivada} versao={`${base.numeroRevisao}|${base.arquivada}|${emFoco.vinculadas?.length ?? 0}`} />
      </div>

      <Abas
        rotulo="Seções da base"
        ativa={abaAtiva}
        aoMudar={(nova) => {
          if (nova === 'testar') setTestarAberta(true);
          setAba(nova);
        }}
        prefixoId="base"
        itens={[{ id: 'itens', rotulo: 'Itens', contador: itens.length }, ...(podeTestar ? [{ id: 'testar' as const, rotulo: 'Testar base' }] : []), { id: 'historico', rotulo: 'Histórico de revisões' }]}
      />
      <div role="tabpanel" id={`base-painel-${abaAtiva}`} aria-labelledby={`base-aba-${abaAtiva}`} style={{ marginTop: 'var(--up-space-5)' }}>
        {abaAtiva === 'itens' ? (
          <div className="u-stack">
            {!somenteLeitura && emFoco.agente && emFoco.card && <CartaoCardEmFoco agente={emFoco.agente} card={emFoco.card} vinculo={vinculoDoCard} />}
            {!somenteLeitura && (
              <Cartao titulo="Adicionar conteúdo" descricao="Escolha como você quer alimentar esta base.">
                <div className="u-row">
                  {/* O botao cheio e o do tipo da base: numa base de perguntas e respostas, nao e o de documento. */}
                  <Botao variante={base.tipo === 'FAQ' || base.tipo === 'LINKS' ? 'outline-primary' : 'primary'} icone="arquivo" onClick={() => setModal('documento')}>Enviar documento</Botao>
                  <Botao variante={base.tipo === 'LINKS' ? 'primary' : 'outline-primary'} icone="busca" onClick={() => setModal('link')}>Adicionar link</Botao>
                  <Botao variante={base.tipo === 'FAQ' ? 'primary' : 'outline-primary'} icone="mais" onClick={() => setModal('faq')}>Adicionar pergunta e resposta</Botao>
                </div>
              </Cartao>
            )}
            {erroAcao && !confirmaBase && !arquivandoItem && <Alerta tom="danger" aoFechar={() => setErroAcao(null)}>{erroAcao}</Alerta>}
            <TabelaItens
              itens={itens}
              podeEscrever={!somenteLeitura}
              tituloDoCard={tituloDoCard}
              textoCopiado={textoCopiado}
              tentandoId={tentandoId}
              aoTentarDeNovo={tentarDeNovo}
              aoEditar={setEditando}
              aoArquivar={(i) => { setErroAcao(null); setArquivandoItem(i); }}
              vazio={
                <EstadoVazio
                  nivel="cartao"
                  titulo="Esta base ainda está vazia"
                  descricao={somenteLeitura ? 'Não há itens para mostrar.' : 'Envie um documento, adicione um link ou escreva uma pergunta e resposta para começar.'}
                />
              }
            />
          </div>
        ) : abaAtiva === 'historico' ? (
          <Historico baseId={base.id} versao={base.numeroRevisao ?? 0} />
        ) : null}
        {podeTestar && (testarAberta || testarVisivel) && (
          <div hidden={!testarVisivel}>
            <TestarBase baseId={base.id} idsItens={new Set(itens.map((i) => i.id))} aoVerItem={() => setAba('itens')} ativa={testarVisivel} />
          </div>
        )}
      </div>

      <ModalDadosBase aberto={modal === 'dados'} aoFechar={() => setModal(null)} base={base} aoSalvo={(b) => { aplicar(b); setModal(null); }} />
      <ModalDocumento aberto={modal === 'documento'} aoFechar={() => setModal(null)} baseId={base.id} aoAdicionado={aposAdicionar} card={cardDoItem} />
      <ModalLink aberto={modal === 'link'} aoFechar={() => setModal(null)} baseId={base.id} aoAdicionado={aposAdicionar} card={cardDoItem} />
      <ModalFaq aberto={modal === 'faq'} aoFechar={() => setModal(null)} baseId={base.id} aoSalvo={(n) => aposAdicionar(n)} card={cardDoItem} />
      <GavetaFaq aberto={editando?.tipo === 'FAQ'} aoFechar={() => setEditando(null)} baseId={base.id} item={editando} aoSalvo={aposEditar} />
      <GavetaTexto baseId={base.id} item={editando?.tipo === 'DOCUMENTO' ? editando : null} aoFechar={() => setEditando(null)} aoSalvo={aposEditar} />

      <ModalConfirmacao
        aberto={confirmaBase}
        aoFechar={() => setConfirmaBase(false)}
        aoConfirmar={alternarArquivamento}
        carregando={acaoCarregando}
        erro={erroAcao}
        titulo={empresa ? `Arquivar a base ${base.nome} do cliente ${empresa.nome}?` : 'Arquivar esta base?'}
        rotuloConfirmar="Arquivar base"
        descricao={
          <>
            <p>
              A base sai do catálogo e não pode ser vinculada a novos agentes. <strong>Agentes que usam esta base deixam de poder publicar com ela</strong> até você restaurá-la ou removê-la do agente. O conteúdo e o histórico ficam guardados e você pode restaurar quando quiser.
            </p>
            <AgentesAfetadosAoArquivar baseId={base.id} />
          </>
        }
      />
      <ModalConfirmacao
        aberto={arquivandoItem !== null}
        aoFechar={() => setArquivandoItem(null)}
        aoConfirmar={arquivarItem}
        carregando={acaoCarregando}
        erro={erroAcao}
        titulo={empresa ? `Arquivar este item da base do cliente ${empresa.nome}?` : 'Arquivar este item?'}
        rotuloConfirmar="Arquivar item"
        descricao={
          <>
            <ImpactoDaBase baseId={base.id} />
            <p>O item deixa de fazer parte da base a partir de uma nova revisão. Agentes já publicados continuam com a revisão anterior, e o histórico preserva o item.</p>
          </>
        }
      />
    </Pagina>
  );
}
