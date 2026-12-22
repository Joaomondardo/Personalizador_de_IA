'use client';

import { useRef, useState } from 'react';
import { Alerta, Botao, BotaoLink, Icone, Selo } from '@/componentes';
import type { CardBaseAgente, VinculoBase } from '../../../../_api/agentes';
import { CARD_DOS_PRODUTOS } from '../../../../_api/produtos-na-base';
import { useAmbienteBases } from '../../../bases/_componentes/ambiente';
import { ModalFaq } from '../../../bases/_componentes/ModaisItem';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { useEditor } from './contexto';

/**
 * Cards da base do agente do catalogo (E3.1, versao enxuta): o que o agente precisa saber, com o que ja tem conteudo.
 * O conteudo entra na base (tela da base, com o card marcado). Card obrigatorio sem item pronto impede so a publicacao.
 */
export function CardsDaBase({ agenteId, cards, vinculos, podeAdicionar }: { agenteId: string; cards: CardBaseAgente[]; vinculos: VinculoBase[]; podeAdicionar: boolean }) {
  if (cards.length === 0) return null;
  const obrigatorios = cards.filter((c) => c.obrigatorio);
  const prontos = obrigatorios.filter((c) => c.preenchido).length;
  // Bases onde da para adicionar: vinculadas e utilizaveis (arquivada ou indisponivel nao recebe conteudo).
  const bases = vinculos.filter((v) => v.situacao === 'OK' || v.situacao === 'REVISAO_NOVA');
  const revisaoNova = vinculos.some((v) => v.situacao === 'REVISAO_NOVA');
  const { irParaEtapa, salvarVinculos, recarregarAgente, produtosNaBase } = useEditor();
  const naBase =
    produtosNaBase && produtosNaBase.estado !== 'ORIGEM'
      ? { baseId: produtosNaBase.baseId, congelado: produtosNaBase.estado === 'COPIADO', vinculada: vinculos.some((v) => v.baseId === produtosNaBase.baseId) }
      : null;
  const { dadosEmpresa, nomeDaEmpresa } = useAmbienteAgentes();
  const { api: basesApi } = useAmbienteBases();
  // "Adicionar resposta" (QA 19/12): o mesmo diálogo de pergunta e resposta da tela da base, sem sair do editor.
  // Sem base vinculada, a base "Informações de <nome fantasia>" só é criada e vinculada quando a primeira resposta é salva; cancelar não cria nada.
  const [alvo, setAlvo] = useState<CardBaseAgente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const baseCriada = useRef<string | null>(null);

  function abrirResposta(card: CardBaseAgente) {
    setErro(null);
    setAviso(null);
    baseCriada.current = null;
    setAlvo(card);
  }

  async function criarItem(corpo: { pergunta: string; resposta: string; cardId?: string }) {
    let fantasia = '';
    try {
      fantasia = (await dadosEmpresa.obter()).rascunho.dados.nomeFantasia.trim();
    } catch {
      fantasia = '';
    }
    const nome = `Informações de ${fantasia || nomeDaEmpresa}`.slice(0, 120);
    const criada = await basesApi.criar({ nome, descricao: 'Criada pelo editor do agente para guardar as respostas dos cards.', tipo: 'FAQ' });
    baseCriada.current = nome;
    try {
      const r = await basesApi.adicionarFaq(criada.id, corpo);
      await salvarVinculos([...vinculos.map((v) => ({ baseId: v.baseId, revisaoId: v.revisaoId })), { baseId: criada.id }]);
      return r;
    } catch (e) {
      // A primeira resposta não foi salva: a base criada para ela não fica sobrando.
      baseCriada.current = null;
      await basesApi.arquivar(criada.id).catch(() => undefined);
      throw e;
    }
  }

  function aposSalvar() {
    const criada = baseCriada.current;
    setAlvo(null);
    if (criada) setAviso(`Criamos a base "${criada}" para este agente.`); // Texto aprovado pelo João em 21/12
    else recarregarAgente();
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
        {bases.length === 0 && ' Vincule uma base abaixo para começar a preencher.'}
      </p>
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
          return <CartaoCard key={c.id} card={c} agenteId={agenteId} bases={recebe ? bases : []} podeAdicionar={recebe} aoAdicionarResposta={() => abrirResposta(c)} aoEditarProdutos={() => irParaEtapa('empresa')} produtos={produtos} />;
        })}
      </ul>
      {alvo && <ModalFaq aberto aoFechar={() => setAlvo(null)} baseId={bases[0]?.baseId ?? ''} {...(bases.length === 0 ? { criarItem } : {})} card={{ id: alvo.id, titulo: alvo.titulo }} aoSalvo={aposSalvar} />}
    </section>
  );
}

function situacaoDoCard(c: CardBaseAgente): { status: 'concluido' | 'pendente' | 'inativo'; rotulo: string } {
  if (c.preenchido) return { status: 'concluido', rotulo: 'Com conteúdo' };
  return c.obrigatorio ? { status: 'pendente', rotulo: 'Falta preencher' } : { status: 'inativo', rotulo: 'Sem conteúdo' };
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

function CartaoCard({ card, agenteId, bases, podeAdicionar, aoAdicionarResposta, aoEditarProdutos, produtos }: { card: CardBaseAgente; agenteId: string; bases: VinculoBase[]; podeAdicionar: boolean; aoAdicionarResposta: () => void; aoEditarProdutos: () => void; produtos?: ProdutosDoCard }) {
  const s = situacaoDoCard(card);
  const { raiz, empresa } = useAmbienteBases();
  // A Upp vê o item na base, mas o texto só é lido e editado pelo cliente (DEV-363). Texto aprovado pelo João em 21/12.
  const editarNaBase = empresa ? { rotulo: 'Abrir a base', acessivel: `Abrir a base do card ${card.titulo}` } : { rotulo: 'Editar na base', acessivel: `Editar na base o card ${card.titulo}` };
  const destino = (baseId: string) => `${raiz}/${baseId}?agente=${encodeURIComponent(agenteId)}&card=${encodeURIComponent(card.id)}`;
  // Texto aprovado pelo João em 21/12: a dica diz só o que cada botão faz, e só os botões que o card mostra.
  const dicaDosBotoes = [
    !card.preenchidoPelaEmpresa && podeAdicionar ? 'Adicionar resposta: você escreve a pergunta e a resposta, e ela fica guardada neste card.' : null,
    !card.preenchidoPelaEmpresa && bases.length > 0 ? 'Adicionar conteúdo: abre a base para enviar texto, PDF, imagem ou link.' : null,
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
