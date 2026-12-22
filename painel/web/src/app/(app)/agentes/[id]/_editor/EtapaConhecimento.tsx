'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Alerta, Botao, BotaoLink, EstadoErro, EstadoVazio, Esqueleto, Icone, Selo } from '@/componentes';
import { mensagemDeErro } from '@/lib/erros';
import { formatarBytes } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import { ROTULO_TIPO_BASE, type ResumoBase } from '../../../../_api/bases';
import type { SituacaoBase, VinculoBase } from '../../../../_api/agentes';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { useAmbienteBases } from '../../../bases/_componentes/ambiente';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { baseFicouPronta, ehBaseDoAgente } from '../../../bases/_componentes/baseDoAgente';
import type { RevisaoCriada } from '../../../bases/_componentes/ModaisItem';
import { useAcompanharItens } from '../../../bases/_componentes/useAcompanharItens';
import { CardsDaBase } from './CardsDaBase';
import { useEditor } from './contexto';
import { condicaoVale } from './respostas';

const SITUACAO: Record<SituacaoBase, { status: 'ativo' | 'info' | 'erro'; rotulo: string }> = {
  OK: { status: 'ativo', rotulo: 'Em dia' },
  REVISAO_NOVA: { status: 'info', rotulo: 'Revisão nova disponível' },
  BASE_ARQUIVADA: { status: 'erro', rotulo: 'Base arquivada' },
  INDISPONIVEL: { status: 'erro', rotulo: 'Indisponível' },
};

export function EtapaConhecimento() {
  const { agente, config, conhecimento, podeEditar, salvarVinculos, recarregarAgente } = useEditor();
  // "Obrigatório se" (PR T2): o nível do card acompanha a resposta dada agora, sem recarregar a página.
  const cards = (conhecimento?.cards ?? []).map((c) => (c.obrigatorioSe ? { ...c, obrigatorio: condicaoVale(c.obrigatorioSe, agente.perfil.objetivos ?? [], config.objetivo) } : c));
  const { tratarErro, sessao } = useSessao();
  const { api: basesApi, raiz: raizDasBases } = useAmbienteBases();
  const { falar } = useAmbienteAgentes();
  // Lê de novo quando alguma base vinculada ganha revisão: o número da revisão nova vem daqui.
  const revisoesAtuais = (conhecimento?.vinculos ?? []).map((v) => v.revisaoAtualId).join();
  const consultas = useRef(0);
  const catalogo = useCarregar(async (s) => {
    consultas.current += 1;
    try {
      return await basesApi.listar({}, s);
    } finally {
      consultas.current -= 1;
    }
  }, [sessao.conta.id, basesApi, revisoesAtuais]);
  /** Revisões escolhidas nesta visita, por base: o aviso do que falta para valer nas conversas. */
  const [escolhidas, setEscolhidas] = useState<Record<string, string>>({});
  const [trabalhando, setTrabalhando] = useState<ReadonlySet<string>>(new Set());
  const [erro, setErro] = useState<string | null>(null);
  // Lista mais recente (inclusive o que ainda esta sendo gravado): dois cliques seguidos nao podem partir da mesma lista velha.
  const listaRef = useRef<Array<{ baseId: string; revisaoId?: string }>>([]);
  const emVoo = useRef(0);
  /** Número da revisão que o rascunho usa em cada base, junto com `listaRef`: duas respostas seguidas não podem partir do número velho. */
  const numerosRef = useRef<Map<string, number | null>>(new Map());
  const vinculos = conhecimento?.vinculos ?? [];
  if (emVoo.current === 0) {
    listaRef.current = vinculos.map((v) => ({ baseId: v.baseId, revisaoId: v.revisaoId }));
    numerosRef.current = new Map(vinculos.map((v) => [v.baseId, v.numeroRevisao]));
  }
  const editavel = podeEditar && conhecimento?.permissao === 'edicao';

  // Base criada por "Adicionar conteúdo" (DEV-363, E3.1): entra no agente quando o primeiro item fica pronto, mesmo que a pessoa já tenha voltado para cá.
  const criada = editavel ? (catalogo.dados ?? []).find((b) => ehBaseDoAgente(b, agente)) : undefined;
  const criadaVinculada = vinculos.some((v) => v.baseId === criada?.id);
  const esperando = criada && !criadaVinculada && criada.itensProntos === 0 ? criada : null;
  useAcompanharItens(esperando !== null, esperando ? [{ id: esperando.id, status: 'PROCESSANDO' }] : undefined, () => {
    if (consultas.current === 0) catalogo.recarregarSilencioso();
  });
  const tentada = useRef<string | null>(null);
  useEffect(() => {
    if (!criada || !baseFicouPronta(agente.id, criada, criadaVinculada) || tentada.current === criada.id) return;
    tentada.current = criada.id; // uma vez por visita: se falhar, a base segue na lista "Adicionar uma base", com o erro à vista
    void gravar(criada.id, (l) => (l.some((x) => x.baseId === criada.id) ? l : [...l, { baseId: criada.id }]));
  });
  if (!conhecimento) return null;
  const vinculadas = new Set(vinculos.map((v) => v.baseId));
  const disponiveis = (catalogo.dados ?? []).filter((b) => !b.arquivada && !vinculadas.has(b.id));

  async function gravar(chave: string, mudar: (lista: Array<{ baseId: string; revisaoId?: string }>) => Array<{ baseId: string; revisaoId?: string }>) {
    const lista = mudar(listaRef.current);
    listaRef.current = lista;
    emVoo.current += 1;
    setTrabalhando((t) => new Set(t).add(chave));
    setErro(null);
    try {
      await salvarVinculos(lista);
      return true;
    } catch (e) {
      // A gravacao falhou: volta a lista do servidor, para a proxima tentativa nao carregar a alteracao recusada.
      listaRef.current = vinculos.map((v) => ({ baseId: v.baseId, revisaoId: v.revisaoId }));
      if (!tratarErro(e)) setErro(mensagemDeErro(e));
      return false;
    } finally {
      emVoo.current -= 1;
      setTrabalhando((t) => {
        const n = new Set(t);
        n.delete(chave);
        return n;
      });
    }
  }

  async function usarRevisaoNova(v: VinculoBase) {
    const revisaoId = v.revisaoAtualId;
    if (!revisaoId) return;
    if (await gravar(v.baseId, (l) => l.map((x) => (x.baseId === v.baseId ? { baseId: x.baseId, revisaoId } : x)))) setEscolhidas((e) => ({ ...e, [v.baseId]: revisaoId }));
  }

  /**
   * A resposta dada pelo card já vale no rascunho deste agente. Só quando a revisão dela é a seguinte à que o rascunho usa: se entrou outra
   * mudança na base antes, a pessoa ainda não a viu, e continua valendo o clique em "Usar a revisão".
   */
  async function adotarResposta(baseId: string, revisao: RevisaoCriada) {
    if (!editavel || numerosRef.current.get(baseId) !== revisao.numero - 1) return recarregarAgente();
    numerosRef.current.set(baseId, revisao.numero);
    if (await gravar(baseId, (l) => l.map((x) => (x.baseId === baseId ? { baseId, revisaoId: revisao.id } : x)))) setEscolhidas((e) => ({ ...e, [baseId]: revisao.id }));
    else recarregarAgente();
  }
  const naoPublicado = agente.alteracoesPendentes || !agente.versaoPublicada;

  return (
    <div className="u-agente-etapa">
      {podeEditar && !editavel && conhecimento.permissao === 'leitura' && <Alerta tom="info">As bases deste agente são definidas pela Upp. Você pode ver quais são, mas não alterá-las.</Alerta>}
      {erro && <Alerta tom="danger" aoFechar={() => setErro(null)}>{erro}</Alerta>}

      {/* Conteudo vai para a base (escrita de gestor); o leitor so ve o que falta. */}
      <CardsDaBase agente={agente} cards={cards} vinculos={vinculos} podeEditar={podeEditar} podeVincular={editavel} esperando={esperando?.nome ?? null} aoResponder={adotarResposta} />

      <section aria-labelledby="bases-vinculadas">
        <h3 id="bases-vinculadas" className="u-agente-grupo__titulo">Bases do agente</h3>
        {vinculos.length === 0 ? (
          <EstadoVazio nivel="cartao" titulo="Nenhuma base vinculada" descricao={falar(`Sem bases, o agente não tem informações da sua empresa para consultar. ${podeEditar ? 'Você pode testá-lo assim, mas ele vai responder só com o que está na configuração.' : 'Ele responde só com o que está na configuração.'}`)} />
        ) : (
          <ul className="u-agente-bases">
            {vinculos.map((v) => (
              <LinhaVinculo key={v.baseId} v={v} editavel={editavel} trabalhando={trabalhando.has(v.baseId)} aoRemover={() => gravar(v.baseId, (l) => l.filter((x) => x.baseId !== v.baseId))} numeroDaNova={catalogo.dados?.find((b) => b.id === v.baseId && b.revisaoAtualId === v.revisaoAtualId)?.numeroRevisao ?? null} recemEscolhida={naoPublicado && escolhidas[v.baseId] === v.revisaoId} aoAtualizar={() => usarRevisaoNova(v)} />
            ))}
          </ul>
        )}
      </section>

      {editavel && (
        <section aria-labelledby="bases-catalogo">
          <div className="u-agente-grupo__linha">
            <h3 id="bases-catalogo" className="u-agente-grupo__titulo">Adicionar uma base</h3>
            <BotaoLink href={raizDasBases} variante="ghost" tamanho="sm" iconeFinal="chevron-direita">Gerenciar bases</BotaoLink>
          </div>
          {catalogo.carregando ? (
            <div className="u-stack" role="status" aria-live="polite">
              <span className="u-sr-only">Carregando bases</span>
              <Esqueleto altura="4.5rem" />
              <Esqueleto altura="4.5rem" />
            </div>
          ) : catalogo.erro ? (
            <EstadoErro mensagem="Não foi possível carregar as bases da empresa." aoTentarDeNovo={catalogo.recarregar} tentando={catalogo.recarregando} />
          ) : disponiveis.length === 0 ? (
            <EstadoVazio nivel="cartao" titulo={(catalogo.dados ?? []).length === 0 ? falar('Sua empresa ainda não tem bases') : 'Todas as bases já estão neste agente'} descricao="Crie uma base com documentos, links ou perguntas e respostas e volte aqui para vinculá-la." acao={<BotaoLink href={raizDasBases} variante="outline-primary">Ir para as bases</BotaoLink>} />
          ) : (
            <ul className="u-agente-bases">
              {disponiveis.map((b) => (
                <CartaoBaseDisponivel key={b.id} base={b} trabalhando={trabalhando.has(b.id)} aoAdicionar={() => gravar(b.id, (l) => (l.some((x) => x.baseId === b.id) ? l : [...l, { baseId: b.id }]))} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

interface PropsLinha {
  v: VinculoBase;
  editavel: boolean;
  trabalhando: boolean;
  /** `null` enquanto a lista de bases não chega: o botão aparece sem o número. */
  numeroDaNova: number | null;
  recemEscolhida: boolean;
  aoRemover: () => void;
  aoAtualizar: () => void;
}

function LinhaVinculo({ v, editavel, trabalhando, numeroDaNova, recemEscolhida, aoRemover, aoAtualizar }: PropsLinha) {
  const { raiz, empresa } = useAmbienteBases();
  const { falar } = useAmbienteAgentes();
  const s = SITUACAO[v.situacao];
  return (
    <li className="u-agente-base">
      <div className="u-agente-base__corpo">
        <div className="u-agente-base__topo">
          <Link href={`${raiz}/${v.baseId}`} className="u-link u-agente-base__nome">{v.baseNome}</Link>
          <Selo status={s.status}>{s.rotulo}</Selo>
        </div>
        <p className="u-agente-base__meta">{v.numeroRevisao !== null ? `Usando a revisão ${v.numeroRevisao}.` : 'Revisão não encontrada.'}</p>
        {/* Textos aprovados pelo João em 21/12 (DEV-363, seção 7). */}
        {recemEscolhida && <p className="u-agente-base__aviso" role="status"><Icone nome="info" />{empresa ? 'O rascunho' : 'O teste'} já usa a revisão {v.numeroRevisao}. Publique para valer nas conversas.</p>}
        {v.situacao === 'REVISAO_NOVA' && <p className="u-agente-base__aviso"><Icone nome="info" />A base mudou depois que você a vinculou. Atualize para o agente usar o conteúdo novo e publique de novo.</p>}
        {v.situacao === 'BASE_ARQUIVADA' && <p className="u-agente-base__aviso"><Icone nome="alerta" />Esta base foi arquivada. O agente não pode ser publicado com ela: remova-a ou peça para restaurar a base.</p>}
        {v.situacao === 'INDISPONIVEL' && <p className="u-agente-base__aviso"><Icone nome="alerta" />{falar('Esta base não está mais disponível para a sua empresa. Remova-a do agente.')}</p>}
      </div>
      {editavel && (
        <div className="u-agente-base__acoes">
          {v.situacao === 'REVISAO_NOVA' && v.revisaoAtualId && (
            <Botao variante="outline-primary" tamanho="sm" icone="recarregar" onClick={aoAtualizar} carregando={trabalhando} textoCarregando="Atualizando...">{numeroDaNova === null ? 'Usar a revisão nova' : `Usar a revisão ${numeroDaNova}`}</Botao>
          )}
          <Botao variante="ghost" tamanho="sm" icone="lixeira" aria-label={`Remover a base ${v.baseNome}`} onClick={aoRemover} disabled={trabalhando}>Remover</Botao>
        </div>
      )}
    </li>
  );
}

/**
 * Por que a base ainda não pode ser vinculada (`null` = pode). Ordem: erro pede ação do cliente, depois processamento (basta esperar), depois base vazia.
 * Aprovados pelo João em 21/12: os três textos abaixo.
 */
export function motivoBaseIndisponivel(base: Pick<ResumoBase, 'disponibilidade' | 'itensComErro' | 'itensProcessando'>): string | null {
  if (base.disponibilidade === 'disponivel') return null;
  if (base.itensComErro > 0) return 'Esta base tem itens com erro. Abra a base para ver o motivo.'; // texto aprovado pelo João em 21/12
  if (base.itensProcessando > 0 || base.disponibilidade === 'processando') return 'Os itens ainda estão sendo processados. Aguarde alguns instantes.'; // texto aprovado pelo João em 21/12
  return 'Adicione pelo menos um item à base antes de vinculá-la.'; // texto aprovado pelo João em 21/12
}

export function CartaoBaseDisponivel({ base, trabalhando, aoAdicionar }: { base: ResumoBase; trabalhando: boolean; aoAdicionar: () => void }) {
  const { raiz } = useAmbienteBases();
  const motivo = motivoBaseIndisponivel(base);
  const idMotivo = `motivo-base-${base.id}`;
  return (
    <li className="u-agente-base">
      <div className="u-agente-base__corpo">
        <div className="u-agente-base__topo">
          <span className="u-agente-base__nome">{base.nome}</span>
          <Selo>{ROTULO_TIPO_BASE[base.tipo]}</Selo>
        </div>
        {base.descricao && <p className="u-agente-base__meta">{base.descricao}</p>}
        <p className="u-agente-base__meta">{base.quantidadeItens === 1 ? '1 item' : `${base.quantidadeItens} itens`}, {formatarBytes(base.tamanhoBytes)}</p>
        {motivo && (
          <p id={idMotivo} className="u-agente-base__aviso">
            <Icone nome="info" />
            <span>{motivo} <Link href={`${raiz}/${base.id}`} className="u-link">Abrir base</Link></span>
          </p>
        )}
      </div>
      <div className="u-agente-base__acoes">
        <Botao variante="outline-primary" tamanho="sm" icone="mais" aria-label={`Adicionar a base ${base.nome}`} aria-describedby={motivo ? idMotivo : undefined} onClick={aoAdicionar} disabled={motivo !== null} carregando={trabalhando} textoCarregando="Adicionando...">Adicionar</Botao>
      </div>
    </li>
  );
}
