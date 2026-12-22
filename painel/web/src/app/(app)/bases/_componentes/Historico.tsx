'use client';

import { EstadoErro, EstadoVazio, Selo, Tabela } from '@/componentes';
import { formatarDataHora } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import { useAmbienteBases } from './ambiente';

export function Historico({ baseId, versao }: { baseId: string; versao: number }) {
  const { api } = useAmbienteBases();
  const { dados, carregando, erro, recarregar } = useCarregar((s) => api.revisoes(baseId, s), [baseId, versao]);
  if (erro) return <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar o histórico de revisões." />;
  return (
    <Tabela
      legenda="Histórico de revisões da base"
      carregando={carregando}
      linhas={dados ?? []}
      chave={(r) => r.id}
      vazio={<EstadoVazio nivel="tabela" titulo="Ainda não há revisões" descricao="A primeira revisão nasce quando você adiciona conteúdo." />}
      colunas={[
        { id: 'n', cabecalho: 'Revisão', celula: (r) => <strong>{`Revisão ${r.numero}`}</strong> },
        { id: 'resumo', cabecalho: 'O que mudou', larguraMinima: '14rem', celula: (r) => r.resumo },
        { id: 'autor', cabecalho: 'Autor', celula: (r) => r.autor.nome ?? 'Sistema' },
        { id: 'data', cabecalho: 'Data', celula: (r) => formatarDataHora(r.criadoEm) },
        { id: 'itens', cabecalho: 'Itens', alinhamento: 'direita', celula: (r) => r.quantidadeItens },
        { id: 'atual', cabecalho: 'Situação', celula: (r) => (r.atual ? <Selo status="ativo">Atual</Selo> : <Selo>Anterior</Selo>) },
      ]}
    />
  );
}
