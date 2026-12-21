'use client';

import { CabecalhoPagina, EsqueletoPagina, EstadoErro, Pagina } from '@/componentes';
import { useCarregar } from '@/lib/usarCarregar';
import { guiaUppApi } from '../../../_api/guia-upp';
import { Guias, type EtapaDoGuia } from '../../../_componentes/Guias';
import { TEXTOS_GUIA } from '../../../_guias/textos';

/**
 * Pagina Guias da equipe Upp. As tarefas vem da API, que so as entrega a uma conta da Upp. Nenhum texto delas pode ficar no codigo do painel,
 * que qualquer pessoa baixa sem entrar (conferido por e2e/guia-separado.spec.ts).
 */
export function ConteudoGuiasUpp({ etapas }: { etapas: readonly EtapaDoGuia[] }) {
  const { dados, carregando, erro, recarregar } = useCarregar((s) => guiaUppApi.obter(s), []);
  if (dados) return <Guias titulo={TEXTOS_GUIA.titulo} descricao={dados.descricao} tarefas={dados.tarefas} publico="upp" etapas={etapas} />;
  if (!erro) return <EsqueletoPagina />;
  return (
    <Pagina larga>
      <CabecalhoPagina titulo={TEXTOS_GUIA.titulo} />
      <EstadoErro aoTentarDeNovo={recarregar} tentando={carregando} />
    </Pagina>
  );
}
