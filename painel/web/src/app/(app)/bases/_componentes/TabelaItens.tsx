'use client';

import { Botao, EstadoVazio, Selo, Tabela } from '@/componentes';
import { formatarBytes, formatarDataHora } from '@/lib/formatar';
import type { ItemBase, TipoItem } from '../../../_api/bases';
import { SeloStatusItem } from './rotulos';

const ROTULO_ITEM: Record<TipoItem, string> = { DOCUMENTO: 'Documento', LINK: 'Link', FAQ: 'Pergunta e resposta' };

interface Props {
  itens: ItemBase[];
  podeEscrever: boolean;
  tentandoId: string | null;
  aoTentarDeNovo: (item: ItemBase) => void;
  aoEditar: (item: ItemBase) => void;
  aoArquivar: (item: ItemBase) => void;
  /** Item copiado do cadastro (produtos e serviços): o único documento com texto editável. `congelado` = durante a cópia, ninguém mexe nele. */
  textoCopiado?: { itemLogicoId: string; congelado: boolean };
  vazio?: React.ReactNode;
  /** Titulo do card (E3) de um item, quando a base foi aberta a partir de um agente; `undefined` = nao mostra. */
  tituloDoCard?: (cardId: string | null | undefined) => string | undefined;
}

export function TabelaItens({ itens, podeEscrever, tentandoId, aoTentarDeNovo, aoEditar, aoArquivar, vazio, tituloDoCard, textoCopiado }: Props) {
  const copiado = (i: ItemBase) => i.itemLogicoId === textoCopiado?.itemLogicoId;
  return (
    <Tabela
      legenda="Itens da base de conhecimento"
      linhas={itens}
      chave={(i) => i.id}
      vazio={vazio ?? <EstadoVazio nivel="tabela" titulo="Nenhum item nesta base" />}
      colunas={[
        { id: 'tipo', cabecalho: 'Tipo', celula: (i) => <Selo>{ROTULO_ITEM[i.tipo]}</Selo> },
        {
          id: 'titulo',
          cabecalho: 'Título ou pergunta',
          larguraMinima: '14rem',
          celula: (i) => (
            <div>
              <strong style={{ fontWeight: 'var(--up-font-weight-medium)', color: 'var(--up-text-heading)' }}>{i.tipo === 'FAQ' ? (i.pergunta ?? i.titulo) : i.titulo}</strong>
              {i.tipo === 'LINK' && i.origem && <div className="u-linha-campo__apoio">{i.origem}</div>}
              {tituloDoCard?.(i.cardId) && <div style={{ marginTop: 'var(--up-space-1)' }}><Selo status="info">Card: {tituloDoCard(i.cardId)}</Selo></div>}
              {copiado(i) && textoCopiado?.congelado && <div className="u-linha-campo__apoio">Este texto está sendo levado para a base. Por enquanto, ele não pode ser editado nem arquivado.</div>}
              {i.status === 'ERRO' && (
                <div className="u-error" role="note">
                  <span>Não foi possível processar: {i.erro ?? 'erro desconhecido'}</span>
                </div>
              )}
              <div className="u-linha-campo__apoio">Atualizado em {formatarDataHora(i.atualizadoEm)}</div>
            </div>
          ),
        },
        { id: 'status', cabecalho: 'Status', celula: (i) => <SeloStatusItem valor={i.status} /> },
        { id: 'tamanho', cabecalho: 'Tamanho', celula: (i) => (i.tamanhoBytes === null ? 'Não se aplica' : formatarBytes(i.tamanhoBytes)) },
        {
          id: 'acoes',
          cabecalho: 'Ações',
          rotuloOculto: true,
          alinhamento: 'direita',
          celula: (i) =>
            podeEscrever ? (
              <div className="u-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                {i.status === 'ERRO' && (
                  <Botao variante="outline-primary" tamanho="sm" icone="recarregar" carregando={tentandoId === i.id} textoCarregando="Reenviando..." onClick={() => aoTentarDeNovo(i)}>
                    Tentar de novo
                  </Botao>
                )}
                {copiado(i) && !textoCopiado?.congelado && <Botao soIcone icone="editar" variante="ghost" tamanho="sm" aria-label={`Editar o texto ${i.titulo}`} onClick={() => aoEditar(i)} />}
                {i.tipo === 'FAQ' && <Botao soIcone icone="editar" variante="ghost" tamanho="sm" aria-label={`Editar a pergunta ${i.pergunta ?? i.titulo}`} onClick={() => aoEditar(i)} />}
                {!(copiado(i) && textoCopiado?.congelado) && <Botao soIcone icone="caixa" variante="ghost" tamanho="sm" aria-label={`Arquivar o item ${i.tipo === 'FAQ' ? (i.pergunta ?? i.titulo) : i.titulo}`} onClick={() => aoArquivar(i)} />}
              </div>
            ) : null,
        },
      ]}
    />
  );
}
