'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AbasPilula, Alternador, Botao, Busca, CabecalhoPagina, Esqueleto, EstadoErro, EstadoVazio, Icone, Pagina, Selo, textoContador } from '@/componentes';
import { formatarBytes, formatarData } from '@/lib/formatar';
import { useAtrasado, useCarregar } from '@/lib/usarCarregar';
import { useSessao } from '../../_sessao/ProvedorSessao';
import { ROTULO_TIPO_BASE, type ResumoBase, type TipoBase } from '../../_api/bases';
import { useAmbienteBases } from './_componentes/ambiente';
import { ModalDadosBase } from './_componentes/ModalDadosBase';
import { SeloDisponibilidade } from './_componentes/rotulos';

type FiltroTipo = 'TODOS' | TipoBase;

const ABAS: Array<{ id: FiltroTipo; rotulo: string }> = [
  { id: 'TODOS', rotulo: 'Todos' },
  { id: 'DOCUMENTOS', rotulo: ROTULO_TIPO_BASE.DOCUMENTOS },
  { id: 'LINKS', rotulo: ROTULO_TIPO_BASE.LINKS },
  { id: 'FAQ', rotulo: ROTULO_TIPO_BASE.FAQ },
  { id: 'MISTA', rotulo: ROTULO_TIPO_BASE.MISTA },
];

/** `agentes`: quantos usam a base; `null` = ainda não lido ou a leitura falhou, e o cartão não mostra número nenhum. PROPOSTA (textos). */
function CartaoBase({ base, agentes }: { base: ResumoBase; agentes: number | null }) {
  const { raiz, empresa } = useAmbienteBases();
  // Na Área da Upp a lista já está dentro da seção "Bases de conhecimento" (h2) da empresa.
  const Titulo = empresa ? 'h3' : 'h2';
  return (
    <article className={base.arquivada ? 'u-item-card u-item-card--arquivado' : 'u-item-card'}>
      <div className="u-item-card__topo">
        <Titulo className="u-item-card__titulo">
          <Link href={`${raiz}/${base.id}`}>{base.nome}</Link>
        </Titulo>
        <SeloDisponibilidade valor={base.disponibilidade} />
      </div>
      <div className="u-row">
        <Selo>{ROTULO_TIPO_BASE[base.tipo]}</Selo>
        {base.itensComErro > 0 && <Selo status="erro">{base.itensComErro === 1 ? '1 item com erro' : `${base.itensComErro} itens com erro`}</Selo>}
      </div>
      {base.descricao ? <p className="u-item-card__desc">{base.descricao}</p> : <p className="u-item-card__desc">Sem descrição.</p>}
      <div className="u-item-card__meta">
        <span><Icone nome="arquivo" />{base.quantidadeItens === 1 ? '1 item' : `${base.quantidadeItens} itens`}</span>
        <span>{formatarBytes(base.tamanhoBytes)}</span>
        {agentes !== null && <span><Icone nome="agente" />{agentes === 0 ? 'Nenhum agente usa' : agentes === 1 ? 'Usada por 1 agente' : `Usada por ${agentes} agentes`}</span>}
        <span>Atualizada em {formatarData(base.atualizadoEm)}</span>
      </div>
    </article>
  );
}

function EsqueletoCartoes() {
  return (
    <div className="u-cards-grid" role="status" aria-live="polite">
      <span className="u-sr-only">Carregando bases de conhecimento</span>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="u-item-card" aria-hidden="true">
          <Esqueleto largura="70%" altura="1.25rem" />
          <Esqueleto largura="5rem" altura="1.5rem" forma="pilula" />
          <Esqueleto />
          <Esqueleto largura="60%" />
        </div>
      ))}
    </div>
  );
}

export function ConteudoBases() {
  const router = useRouter();
  const { sessao } = useSessao();
  const { api, raiz, empresa } = useAmbienteBases();
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<FiltroTipo>('TODOS');
  const [arquivadas, setArquivadas] = useState(false);
  const [modal, setModal] = useState(false);
  const buscaAtrasada = useAtrasado(busca.trim());
  const { dados, carregando, recarregando, erro, recarregar } = useCarregar((sinal) => api.listar({ busca: buscaAtrasada, tipo, arquivadas }, sinal), [buscaAtrasada, tipo, arquivadas, sessao.conta.id, api]);
  // Uma leitura só, para a empresa inteira: filtrar a lista não a repete. Se falhar, a lista abre sem o número.
  const contagem = useCarregar(async (sinal) => new Map((await api.agentesPorBase(sinal)).bases.map((b) => [b.baseId, b.agentes])), [sessao.conta.id, api]).dados;

  const filtrando = Boolean(buscaAtrasada) || tipo !== 'TODOS' || arquivadas;
  const bases = dados ?? [];
  const novaBase = <Botao icone="mais" onClick={() => setModal(true)}>Nova base</Botao>;

  const lista = (
    <>
      <div className="u-toolbar">
        <div className="u-toolbar__busca">
          <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar bases pelo nome" placeholder="Buscar bases pelo nome" />
        </div>
        <AbasPilula rotulo="Filtrar por tipo de base" ativa={tipo} aoMudar={setTipo} itens={ABAS} />
        <div className="u-toolbar__fim">
          <Alternador marcado={arquivadas} aoMudar={setArquivadas} rotulo="Mostrar arquivadas" />
        </div>
      </div>

      {carregando ? (
        <EsqueletoCartoes />
      ) : erro ? (
        <EstadoErro mensagem="Não foi possível carregar as bases de conhecimento. Verifique sua conexão e tente de novo." aoTentarDeNovo={recarregar} tentando={recarregando} />
      ) : bases.length === 0 ? (
        filtrando ? (
          <EstadoVazio
            icone="busca"
            titulo="Nenhuma base encontrada"
            descricao="Nenhuma base combina com a busca ou com os filtros escolhidos."
            acao={<Botao variante="outline-primary" onClick={() => { setBusca(''); setTipo('TODOS'); setArquivadas(false); }}>Limpar filtros</Botao>}
          />
        ) : (
          <EstadoVazio
            icone="livro"
            titulo={empresa ? 'Este cliente ainda não tem nenhuma base' : 'Você ainda não criou nenhuma base'}
            descricao="Uma base reúne documentos, links e perguntas e respostas que o agente consulta para responder com informações corretas."
            acao={novaBase}
          />
        )
      ) : (
        <div className="u-cards-grid">
          {bases.map((b) => (
            <CartaoBase key={b.id} base={b} agentes={contagem ? (contagem.get(b.id) ?? 0) : null} />
          ))}
        </div>
      )}

      <ModalDadosBase aberto={modal} aoFechar={() => setModal(false)} aoSalvo={(b) => { setModal(false); router.push(`${raiz}/${b.id}`); }} />
    </>
  );

  // Na Área da Upp, a lista é uma aba da empresa: o cabeçalho da página é o da empresa.
  if (empresa) {
    return (
      <section aria-labelledby="bases-da-empresa">
        <div className="u-row u-espaco-abaixo" style={{ justifyContent: 'space-between' }}>
          <h2 id="bases-da-empresa">Bases de conhecimento</h2>
          {novaBase}
        </div>
        {lista}
      </section>
    );
  }
  return (
    <Pagina>
      <CabecalhoPagina
        titulo="Bases de conhecimento"
        contador={dados ? textoContador(bases.length, 'base', 'bases', true) : undefined}
        descricao="O conteúdo que seus agentes usam para responder."
        acaoPrimaria={novaBase}
        aoRecarregar={recarregar}
        recarregando={recarregando}
      />
      {lista}
    </Pagina>
  );
}
