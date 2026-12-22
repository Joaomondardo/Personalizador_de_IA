'use client';

import '@/componentes/dados-empresa.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Botao, Cartao, EstadoErro, EstadoVazio, useToast } from '@/componentes';
import { mensagemDeErro } from '@/lib/erros';
import { formatarDataHora } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import type { LinhaRegistro, PaginaRegistro } from '../../_api/registro';
import { useSessao } from '../../_sessao/ProvedorSessao';

/** [APROVADO em 21/12] Todos os textos deste quadro (DEV-361, entrega 7). As acoes vem prontas da API. */
const T = {
  titulo: 'Registro',
  descricao: 'Quem fez cada mudança e quando. Só a equipe Upp vê este quadro. Os registros são apagados depois de 365 dias.',
  carregando: 'Carregando o registro...',
  erro: 'Não foi possível carregar o registro.',
  vazioTitulo: 'Nenhuma ação registrada',
  vazioTexto: 'Quando alguém editar ou publicar, a ação aparece aqui.',
  origem: { UPP: 'Equipe Upp', CLIENTE: 'Cliente', SISTEMA: 'Sistema' },
  alteracoes: (acao: string, n: number) => `${acao} (${n} alterações)`,
  campos: (nomes: string) => `Campos: ${nomes}`,
  carregarMais: 'Carregar mais',
  carregandoMais: 'Carregando...',
} as const;

/** O salvamento automatico gera uma linha por gravacao: as seguidas, da mesma pessoa, aparecem como uma so. */
const EDICOES: readonly string[] = ['agente.rascunho_alterado', 'tenant.dados_alterados'];

interface Grupo extends LinhaRegistro {
  quantas: number;
}

function juntar(linhas: readonly LinhaRegistro[]): Grupo[] {
  const grupos: Grupo[] = [];
  for (const l of linhas) {
    const g = grupos[grupos.length - 1];
    if (g && EDICOES.includes(l.tipo) && g.tipo === l.tipo && g.acao === l.acao && g.pessoa === l.pessoa && g.origem === l.origem) {
      g.quantas += 1;
      g.campos = [...new Set([...g.campos, ...l.campos])];
    } else grupos.push({ ...l, quantas: 1 });
  }
  return grupos;
}

interface Props {
  /** Busca uma pagina. Deve ser estavel (`useCallback`): se mudar, o quadro recarrega. */
  buscar: (cursor?: string, sinal?: AbortSignal) => Promise<PaginaRegistro>;
  /** Muda quando algo foi gravado na tela: o quadro volta a primeira pagina, com a linha nova. */
  marca?: unknown;
  /** Nome do campo como a tela o mostra. Sem nome, o campo nao aparece. */
  rotulos: Readonly<Record<string, string>>;
}

export function QuadroRegistro({ buscar, marca, rotulos }: Props) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const primeira = useCarregar((s) => buscar(undefined, s), [buscar, marca]);
  const [extras, setExtras] = useState<LinhaRegistro[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const atual = useRef(primeira.dados);
  atual.current = primeira.dados;

  useEffect(() => {
    setExtras([]);
    setCursor(primeira.dados?.proximoCursor ?? null);
  }, [primeira.dados]);

  const grupos = useMemo(() => juntar([...(primeira.dados?.itens ?? []), ...extras]), [primeira.dados, extras]);

  async function carregarMais() {
    if (!cursor) return;
    const de = primeira.dados;
    setCarregandoMais(true);
    try {
      const p = await buscar(cursor);
      if (atual.current !== de) return; // a primeira pagina recarregou no meio: estas linhas sao da lista antiga
      setExtras((e) => [...e, ...p.itens]);
      setCursor(p.proximoCursor);
    } catch (e) {
      if (!tratarErro(e)) toast.erro(mensagemDeErro(e));
    } finally {
      setCarregandoMais(false);
    }
  }

  return (
    <Cartao titulo={T.titulo} descricao={T.descricao}>
      {primeira.carregando ? (
        <p role="status">{T.carregando}</p>
      ) : primeira.erro ? (
        <EstadoErro mensagem={T.erro} aoTentarDeNovo={primeira.recarregar} />
      ) : grupos.length === 0 ? (
        <EstadoVazio nivel="cartao" titulo={T.vazioTitulo} descricao={T.vazioTexto} />
      ) : (
        <div className="u-stack">
          <ul className="u-empresa__versoes">
            {grupos.map((g) => {
              const campos = g.campos.flatMap((c) => rotulos[c] ?? []).join(', ');
              return (
                <li key={g.id} className="u-empresa__versao">
                  <div className="u-empresa__versao-corpo">
                    <span className="u-empresa__vigente-titulo">{g.quantas > 1 ? T.alteracoes(g.acao, g.quantas) : g.acao}</span>
                    <p className="u-apoio">{[g.pessoa, T.origem[g.origem], formatarDataHora(g.quando)].filter(Boolean).join(' · ')}</p>
                    {campos && <p className="u-empresa__versao-nota">{T.campos(campos)}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
          {cursor && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <Botao variante="outline-primary" onClick={() => void carregarMais()} carregando={carregandoMais} textoCarregando={T.carregandoMais}>
                {T.carregarMais}
              </Botao>
            </div>
          )}
        </div>
      )}
    </Cartao>
  );
}
