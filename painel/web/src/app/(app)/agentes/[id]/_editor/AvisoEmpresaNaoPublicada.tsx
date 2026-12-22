'use client';

import { Alerta, BotaoLink } from '@/componentes';
import { useCarregar } from '@/lib/usarCarregar';
import { TEXTOS_DADOS_EMPRESA as T } from '../../../../_componentes/dados-empresa/textos';
import { podeEditarDadosEmpresa } from '../../../../_sessao/permissoes';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { useAmbienteAgentes } from '../../_componentes/ambiente';

/**
 * Aviso no topo do editor do agente (EMP-6, DEV-364): os dados da empresa tem alteracoes nao publicadas. Leitura pela rota da empresa
 * (GET /tenants/atual/empresa). Decisoes do Joao (18/12): so aparece se ja ha versao publicada (antes disso o texto nao vale, e a
 * pendencia "Publique os dados da empresa antes..." cobre o caso); se a leitura falhar, o editor segue sem o aviso; quem edita a
 * empresa ve o link para /empresa, o leitor nao.
 */
export function AvisoEmpresaNaoPublicada() {
  const { sessao } = useSessao();
  const { dadosEmpresa, empresaId, rotaDadosDaEmpresa } = useAmbienteAgentes();
  const { dados } = useCarregar((s) => dadosEmpresa.obter(s), [dadosEmpresa, empresaId]);
  if (!dados || !dados.publicada || !dados.temAlteracoes) return null;
  const acao = podeEditarDadosEmpresa(sessao) ? (
    <BotaoLink href={rotaDadosDaEmpresa} variante="outline-primary" tamanho="sm">
      {T.avisoEditorLink}
    </BotaoLink>
  ) : undefined;
  return (
    <Alerta tom="info" acao={acao}>
      {T.rascunho}
    </Alerta>
  );
}
