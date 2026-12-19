'use client';

import { useState } from 'react';
import { Alerta, Alternador, CabecalhoPagina, Esqueleto, EstadoErro, Pagina, Selo, Tabela, textoContador, useToast } from '@/componentes';
import { mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { useMedia } from '@/lib/usarMedia';
import { ROTULO_TIPO_HABILIDADE, habilidadesApi, type HabilidadeEmpresa } from '../../../_api/habilidades';
import { useSessao } from '../../../_sessao/ProvedorSessao';

function situacao(h: HabilidadeEmpresa) {
  if (!h.implementada) return <Selo status="pendente">Ainda não disponível</Selo>;
  if (!h.liberadaPelaUpp) return <Selo status="inativo">Não liberada pela Upp</Selo>;
  return h.efetiva ? <Selo status="ativo">Ativa na empresa</Selo> : <Selo status="inativo">Desligada na empresa</Selo>;
}

function motivoTravada(h: HabilidadeEmpresa): string | undefined {
  if (!h.implementada) return 'Esta habilidade ainda não está disponível.';
  if (!h.liberadaPelaUpp) return 'A Upp não liberou esta habilidade. Fale com a Upp para usá-la.';
  return undefined;
}

/** Visao da conta cliente: liga e desliga as habilidades que os agentes da empresa podem usar. */
export function HabilidadesEmpresa() {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const { dados, setDados, carregando, recarregando, erro, recarregar } = useCarregar((s) => habilidadesApi.listarDaEmpresa(s), []);
  const [ocupado, setOcupado] = useState<string | null>(null);
  // No celular a tabela rolava para o lado e o botao de ligar ficava fora da tela: vira uma lista, com o botao na frente do nome.
  const estreita = useMedia('(max-width: 599px)');
  const itens = [...(dados?.itens ?? [])].sort((a, b) => a.ordem - b.ordem);

  async function alternar(h: HabilidadeEmpresa, ligar: boolean) {
    setOcupado(h.chave);
    try {
      const nova = await habilidadesApi.alterarDaEmpresa(h.chave, ligar);
      setDados((a) => (a ? { itens: a.itens.map((x) => (x.chave === nova.chave ? nova : x)) } : a));
      toast.sucesso(ligar ? `${h.nome} ligada.` : `${h.nome} desligada. Agentes que a usam só poderão ser testados e publicados sem ela.`);
    } catch (e) {
      if (!tratarErro(e)) toast.erro(mensagemDeErro(e), 'Não foi possível alterar a habilidade');
    } finally {
      setOcupado(null);
    }
  }

  return (
    <Pagina larga>
      <CabecalhoPagina
        titulo="Habilidades"
        contador={dados ? textoContador(itens.length, 'habilidade', 'habilidades', true) : undefined}
        descricao="O que os agentes da sua empresa podem fazer. Ligue só o que a sua empresa usa."
        aoRecarregar={recarregar}
        recarregando={recarregando}
      />
      <div style={{ marginBottom: 'var(--up-space-4)' }}>
        <Alerta tom="info">Desligar uma habilidade não muda agentes já publicados: eles continuam como estão. Só impede testar e publicar um agente que ainda a use.</Alerta>
      </div>
      {erro ? (
        <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar as habilidades." />
      ) : estreita ? (
        <ul className="u-habilidades-empresa" aria-label="Habilidades da empresa" aria-busy={carregando || undefined}>
          {carregando
            ? Array.from({ length: 4 }, (_, i) => (
                <li key={i} className="u-habilidades-empresa__item" aria-hidden="true">
                  <Esqueleto altura="3rem" largura={i % 2 ? '70%' : '90%'} />
                </li>
              ))
            : itens.map((h) => {
                const motivo = motivoTravada(h);
                return (
                  <li key={h.chave} className="u-habilidades-empresa__item">
                    <Alternador
                      marcado={h.habilitadaNaEmpresa}
                      aoMudar={(v) => void alternar(h, v)}
                      desabilitado={Boolean(motivo) || ocupado === h.chave}
                      rotulo={<><span className="u-sr-only">Ligar </span>{h.nome}</>}
                      descricao={motivo ? `${h.descricao} ${motivo}` : h.descricao}
                    />
                    <div className="u-habilidades-empresa__selos">
                      <Selo>{ROTULO_TIPO_HABILIDADE[h.tipo] ?? h.tipo}</Selo>
                      {situacao(h)}
                    </div>
                  </li>
                );
              })}
        </ul>
      ) : (
        <Tabela
          legenda="Habilidades da empresa"
          carregando={carregando}
          linhas={itens}
          chave={(h) => h.chave}
          colunas={[
            { id: 'nome', cabecalho: 'Habilidade', larguraMinima: '16rem', celula: (h) => (<div><strong style={{ fontWeight: 'var(--up-font-weight-medium)', color: 'var(--up-text-heading)' }}>{h.nome}</strong><div className="u-linha-campo__apoio">{h.descricao}</div></div>) },
            { id: 'tipo', cabecalho: 'Tipo', celula: (h) => <Selo>{ROTULO_TIPO_HABILIDADE[h.tipo] ?? h.tipo}</Selo> },
            { id: 'situacao', cabecalho: 'Situação', celula: situacao },
            {
              id: 'liga',
              cabecalho: 'Ligada',
              larguraMinima: '12rem',
              celula: (h) => {
                const motivo = motivoTravada(h);
                return (
                  <Alternador
                    marcado={h.habilitadaNaEmpresa}
                    aoMudar={(v) => void alternar(h, v)}
                    desabilitado={Boolean(motivo) || ocupado === h.chave}
                    rotulo={<span className="u-sr-only">{`Ligar ${h.nome}`}</span>}
                    descricao={motivo}
                  />
                );
              },
            },
          ]}
        />
      )}
    </Pagina>
  );
}
