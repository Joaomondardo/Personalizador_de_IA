'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Alerta, Botao, BotaoLink, Icone, Selo } from '@/componentes';
import { mensagemDeErro } from '@/lib/erros';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import type { CardBaseAgente, VinculoBase } from '../../../../_api/agentes';
import { CARD_DOS_PRODUTOS } from '../../../../_api/produtos-na-base';
import { useAmbienteBases } from '../../../bases/_componentes/ambiente';
import { obterBaseDoAgente } from '../../../bases/_componentes/baseDoAgente';
import { ModalFaq, type RevisaoCriada } from '../../../bases/_componentes/ModaisItem';
import { situacaoDoCard } from '../../../bases/_componentes/situacaoDoCard';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { useEditor } from './contexto';

/**
 * Cards da base do agente do catalogo (E3.1, versao enxuta): o que o agente precisa saber, com o que ja tem conteudo.
 * O conteudo entra na base (tela da base, com o card marcado). Card obrigatorio sem item pronto impede so a publicacao.
 */
export function CardsDaBase({ agente, cards, vinculos, podeEditar, podeVincular, esperando, aoResponder }: {
  agente: { id: string; nome: string };
  cards: CardBaseAgente[];
  vinculos: VinculoBase[];
  podeEditar: boolean;
  /** Sem base, adicionar cria e vincula uma: só para quem pode mudar as bases do agente. */
  podeVincular: boolean;
  /** Nome da base criada para este agente que ainda não tem conteúdo pronto. */
  esperando: string | null;
  /** Uma resposta foi salva numa base já vinculada. */
  aoResponder: (baseId: string, revisao: RevisaoCriada) => void;
}) {
  const agenteId = agente.id;
  if (cards.length === 0) return null;
  const obrigatorios = cards.filter((c) => c.obrigatorio);
  const prontos = obrigatorios.filter((c) => c.preenchido).length;
  // Bases onde da para adicionar: vinculadas e utilizaveis (arquivada ou indisponivel nao recebe conteudo).
  const bases = vinculos.filter((v) => v.situacao === 'OK' || v.situacao === 'REVISAO_NOVA');
  const podeAdicionar = podeEditar && (bases.length > 0 || podeVincular);
  const revisaoNova = vinculos.some((v) => v.situacao === 'REVISAO_NOVA');
  const { irParaEtapa, salvarVinculos, produtosNaBase } = useEditor();
  const naBase =
    produtosNaBase && produtosNaBase.estado !== 'ORIGEM'
      ? { baseId: produtosNaBase.baseId, congelado: produtosNaBase.estado === 'COPIADO', vinculada: vinculos.some((v) => v.baseId === produtosNaBase.baseId) }
      : null;
  const { dadosEmpresa, nomeDaEmpresa } = useAmbienteAgentes();
  const { api: basesApi, raiz } = useAmbienteBases();
  const { tratarErro } = useSessao();
  const router = useRouter();
  // "Adicionar resposta" (QA 19/12): o mesmo diálogo de pergunta e resposta da tela da base, sem sair do editor.
  // Sem base vinculada, a base "Informações de <nome fantasia>" só é criada e vinculada quando a primeira resposta é salva; cancelar não cria nada.
  const [alvo, setAlvo] = useState<CardBaseAgente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const baseCriada = useRef<string | null>(null);
  // Trava síncrona: o segundo clique chega antes de a tela redesenhar o botão desativado.
  const criando = useRef(false);
  const [abrindo, setAbrindo] = useState<string | null>(null);

  function abrirResposta(card: CardBaseAgente) {
    setErro(null);
    setAviso(null);
    baseCriada.current = null;
    setAlvo(card);
  }

  const nomeFantasia = async () => {
    try {
      return (await dadosEmpresa.obter()).rascunho.dados.nomeFantasia.trim() || nomeDaEmpresa;
    } catch {
      return nomeDaEmpresa;
    }
  };
  const baseDosCards = (tipo: 'FAQ' | 'MISTA') => obterBaseDoAgente(basesApi, { agente, nomeDaEmpresa: nomeFantasia, tipo });
  const vincular = (baseId: string) => salvarVinculos([...vinculos.map((v) => ({ baseId: v.baseId, revisaoId: v.revisaoId })), { baseId }]);
  const destino = (baseId: string, cardId: string) => `${raiz}/${baseId}?agente=${encodeURIComponent(agenteId)}&card=${encodeURIComponent(cardId)}`;

  async function criarItem(corpo: { pergunta: string; resposta: string; cardId?: string }) {
    const base = await baseDosCards('FAQ');
    let itemId: string | null = null;
    try {
      const r = await basesApi.adicionarFaq(base.id, corpo);
      itemId = r.item.id;
      await vincular(base.id);
      baseCriada.current = base.nome;
      return r;
    } catch (e) {
      // A primeira resposta não valeu: a base criada para ela não fica sobrando. Na reaproveitada, sai só a resposta, para a nova tentativa não a repetir.
      if (base.nova) await basesApi.arquivar(base.id).catch(() => undefined);
      else if (itemId) await basesApi.arquivarItem(base.id, itemId).catch(() => undefined);
      throw e;
    }
  }

  /** Sem base vinculada: cria (ou reaproveita) a base e abre com o card em foco. Ela só pode ser vinculada quando tiver um item pronto. */
  async function abrirBaseDoCard(card: CardBaseAgente) {
    if (criando.current) return;
    criando.current = true;
    setErro(null);
    setAviso(null);
    setAbrindo(card.id);
    try {
      const base = await baseDosCards('MISTA');
      if (base.itensProntos > 0) await vincular(base.id);
      router.push(destino(base.id, card.id));
    } catch (e) {
      if (!tratarErro(e)) setErro(mensagemDeErro(e));
      setAbrindo(null);
      criando.current = false;
    }
  }

  function aposSalvar(revisao: RevisaoCriada) {
    const criada = baseCriada.current;
    setAlvo(null);
    if (criada) setAviso(`Criamos a base "${criada}" para este agente.`); // Texto aprovado pelo João em 21/12
    else if (bases[0]) aoResponder(bases[0].baseId, revisao);
  }

  return (
    <section aria-labelledby="cards-base">
      <div className="u-agente-grupo__linha">
        <h3 id="cards-base" className="u-agente-grupo__titulo">O que o agente precisa saber</h3>
        {obrigatorios.length > 0 && (
          <span className="u-apoio" aria-live="polite">
            {prontos === obrigatorios.length ? 'Todos os cards obrigatórios têm conteúdo.' : `${prontos} de ${obrigatorios.length} cards obrigatórios com conteúdo.`}
          </span>
        )}
      </div>
      <p className="u-apoio u-agente-cards__intro">
        Cada card diz o que colocar na base para este agente responder bem. Os obrigatórios precisam ter conteúdo pronto para publicar; você pode testar antes.
        {/* PROPOSTA: as duas frases abaixo. */}
        {podeAdicionar && bases.length === 0 && !esperando && ' Este agente ainda não tem uma base em uso. Ao adicionar a primeira resposta ou o primeiro conteúdo, criamos uma para ele.'}
      </p>
      {podeAdicionar && esperando && <p className="u-agente-base__aviso u-agente-cards__intro"><Icone nome="info" />A base "{esperando}" entra neste agente assim que o primeiro conteúdo dela ficar pronto.</p>}
      {erro && <Alerta tom="danger" aoFechar={() => setErro(null)}>{erro}</Alerta>}
      {aviso && <Alerta tom="info" aoFechar={() => setAviso(null)}>{aviso}</Alerta>}
      {revisaoNova && (
        <p className="u-agente-base__aviso u-agente-cards__intro"><Icone nome="info" />Conteúdo novo só conta para os cards depois que você usar a revisão nova da base.</p>
      )}
      <ul className="u-agente-bases">
        {cards.map((c) => {
          // Fora do cadastro, o card de produtos não recebe conteúdo por aqui: o texto é um item só, editado na base (DEV-363).
          const produtos = c.id === CARD_DOS_PRODUTOS && naBase ? { ...naBase, podeEditar: podeAdicionar } : undefined;
          const recebe = podeAdicionar && !produtos;
          return <CartaoCard key={c.id} card={c} destino={(baseId) => destino(baseId, c.id)} vinculos={vinculos} bases={recebe ? bases : []} podeAdicionar={recebe} abrindo={abrindo === c.id} aoAdicionarResposta={() => abrirResposta(c)} aoAdicionarConteudo={() => abrirBaseDoCard(c)} aoEditarProdutos={() => irParaEtapa('empresa')} produtos={produtos} />;
        })}
      </ul>
      {alvo && <ModalFaq aberto aoFechar={() => setAlvo(null)} baseId={bases[0]?.baseId ?? ''} {...(bases.length === 0 ? { criarItem } : {})} card={{ id: alvo.id, titulo: alvo.titulo }} aoSalvo={(_item, _anterior, revisao) => aposSalvar(revisao)} />}
    </section>
  );
}

interface ProdutosDoCard {
  baseId: string;
  /** Durante a cópia, o texto não muda nem no cadastro nem na base. */
  congelado: boolean;
  vinculada: boolean;
  podeEditar: boolean;
}

/** Textos aprovados pelo João em 21/12 (DEV-363, seção 7): o que o card de produtos diz quando o texto está indo ou já foi para a base. */
function avisoDosProdutos({ congelado, vinculada }: ProdutosDoCard): string {
  if (congelado) return 'Estamos levando este texto para a base de conhecimento. Por enquanto, ele não pode ser editado.';
  return vinculada ? 'O texto de produtos e serviços fica na base de conhecimento.' : 'O texto de produtos e serviços fica na base de conhecimento. Adicione essa base a este agente, abaixo.';
}

interface PropsCartaoCard {
  card: CardBaseAgente;
  /** Endereço da base com este card em foco. */
  destino: (baseId: string) => string;
  vinculos: VinculoBase[];
  /** Bases que recebem conteúdo deste card. */
  bases: VinculoBase[];
  podeAdicionar: boolean;
  abrindo: boolean;
  aoAdicionarResposta: () => void;
  /** Só sem base: com base, "Adicionar conteúdo" é um link para ela. */
  aoAdicionarConteudo: () => void;
  aoEditarProdutos: () => void;
  produtos?: ProdutosDoCard;
}

function CartaoCard({ card, destino, vinculos, bases, podeAdicionar, abrindo, aoAdicionarResposta, aoAdicionarConteudo, aoEditarProdutos, produtos }: PropsCartaoCard) {
  const s = situacaoDoCard(card);
  const nomeDaBase = (baseId: string) => vinculos.find((v) => v.baseId === baseId)?.baseNome ?? '';
  const { empresa } = useAmbienteBases();
  // A Upp vê o item na base, mas o texto só é lido e editado pelo cliente (DEV-363). Texto aprovado pelo João em 21/12.
  const editarNaBase = empresa ? { rotulo: 'Abrir a base', acessivel: `Abrir a base do card ${card.titulo}` } : { rotulo: 'Editar na base', acessivel: `Editar na base o card ${card.titulo}` };
  // Texto aprovado pelo João em 21/12: a dica diz só o que cada botão faz, e só os botões que o card mostra.
  const dicaDosBotoes = [
    !card.preenchidoPelaEmpresa && podeAdicionar ? 'Adicionar resposta: você escreve a pergunta e a resposta, e ela fica guardada neste card.' : null,
    !card.preenchidoPelaEmpresa && podeAdicionar ? 'Adicionar conteúdo: abre a base para enviar texto, PDF, imagem ou link.' : null,
    card.preenchidoPelaEmpresa && !produtos ? 'Este card vem da etapa Produtos e serviços. Use Editar para mudar.' : null,
  ].filter((t): t is string => t !== null).join(' ');
  return (
    <li className="u-agente-base" id={`card-base-${card.id}`}>
      <div className="u-agente-base__corpo">
        <div className="u-agente-base__topo">
          <span className="u-agente-base__nome">{card.titulo}</span>
          <Selo>{card.obrigatorio ? 'Obrigatório' : 'Recomendado'}</Selo>
          <Selo status={s.status}>{s.rotulo}</Selo>
        </div>
        {card.paraQueServe && <p className="u-agente-base__meta">{card.paraQueServe}</p>}
        {produtos && <p className="u-agente-base__aviso"><Icone nome="info" />{avisoDosProdutos(produtos)}</p>}
        {!produtos && card.preenchidoPelaEmpresa && <p className="u-agente-base__aviso"><Icone nome="info" />Preenchido na etapa Produtos e serviços{/* Texto aprovado pelo João em 21/12 */}</p>}
        {/* PROPOSTA: a frase do erro. "Abrir base" já é o rótulo da lista de bases. */}
        {(card.itensComErro ?? []).map((e) => (
          <p key={e.baseId} className="u-agente-base__aviso">
            <Icone nome="alerta" />
            <span>{e.quantidade === 1 ? '1 item deste card deu erro' : `${e.quantidade} itens deste card deram erro`} na base "{nomeDaBase(e.baseId)}". <Link href={destino(e.baseId)} className="u-link" aria-label={`Abrir base ${nomeDaBase(e.baseId)} no card ${card.titulo}`}>Abrir base</Link></span>
          </p>
        ))}
        <details className="u-agente-padrao">
          <summary>Como preencher</summary>
          <div className="u-agente-card__guia">
            {card.orientacoes.length > 0 && (
              <>
                <p className="u-agente-base__meta">O que informar:</p>
                <ul className="u-agente-card__lista">
                  {card.orientacoes.map((o) => <li key={o}>{o}</li>)}
                </ul>
              </>
            )}
            {card.exemplo && <p className="u-agente-base__meta">Exemplo: <em>{card.exemplo}</em></p>}
            {dicaDosBotoes && <p className="u-agente-base__meta">{dicaDosBotoes}</p>}
          </div>
        </details>
      </div>
      {produtos && !produtos.congelado && produtos.podeEditar && (
        <div className="u-agente-base__acoes">
          <BotaoLink href={destino(produtos.baseId)} variante="ghost" tamanho="sm" icone={empresa ? 'livro' : 'editar'} aria-label={editarNaBase.acessivel}>{editarNaBase.rotulo}</BotaoLink>
        </div>
      )}
      {card.preenchidoPelaEmpresa && podeAdicionar && (
        <div className="u-agente-base__acoes">
          <Botao variante="ghost" tamanho="sm" icone="editar" aria-label={`Editar ${card.titulo} na etapa Produtos e serviços`} onClick={aoEditarProdutos}>Editar</Botao>
        </div>
      )}
      {!card.preenchidoPelaEmpresa && podeAdicionar && (
        <div className="u-agente-base__acoes">
          <Botao variante={card.preenchido ? 'ghost' : 'outline-primary'} tamanho="sm" icone="mais" aria-label={`Adicionar resposta ao card ${card.titulo}`} onClick={aoAdicionarResposta}>Adicionar resposta</Botao>
        </div>
      )}
      {!card.preenchidoPelaEmpresa && podeAdicionar && bases.length === 0 && (
        <div className="u-agente-base__acoes">
          <Botao variante="outline-primary" tamanho="sm" icone="mais" aria-label={`Adicionar conteúdo ao card ${card.titulo}`} onClick={aoAdicionarConteudo} carregando={abrindo} textoCarregando="Abrindo...">Adicionar conteúdo</Botao>
        </div>
      )}
      {!card.preenchidoPelaEmpresa && bases.length > 0 && (
        <div className="u-agente-base__acoes">
          {bases.length === 1 ? (
            <BotaoLink href={destino(bases[0]!.baseId)} variante={card.preenchido ? 'ghost' : 'outline-primary'} tamanho="sm" icone="mais" aria-label={`Adicionar conteúdo ao card ${card.titulo}`}>Adicionar conteúdo</BotaoLink>
          ) : (
            bases.map((b) => (
              <BotaoLink key={b.baseId} href={destino(b.baseId)} variante="ghost" tamanho="sm" icone="mais" aria-label={`Adicionar conteúdo ao card ${card.titulo} na base ${b.baseNome}`}>Em {b.baseNome}</BotaoLink>
            ))
          )}
        </div>
      )}
    </li>
  );
}
