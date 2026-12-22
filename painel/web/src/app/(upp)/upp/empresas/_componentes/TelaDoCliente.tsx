'use client';

import { useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { BotaoLink, EsqueletoPagina, EstadoErro, EstadoVazio, Icone, Pagina } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { useCarregar } from '@/lib/usarCarregar';
import { AmbienteAgentesDaEmpresa } from '../../../../(app)/agentes/_componentes/ambiente';
import { empresasApi } from '../../../../_api/empresas';

/** Uma tela do cliente aberta pela equipe Upp (DEV-361): carrega a empresa do endereço e mostra a faixa fixa que diz de qual cliente é. */
export function TelaDoCliente({ oQue, carregandoRotulo, children }: { oQue: string; carregandoRotulo: string; children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const { dados: empresa, carregando, erro, recarregar } = useCarregar((s) => empresasApi.obter(id, s), [id]);

  if (carregando) return <EsqueletoPagina rotulo={carregandoRotulo} />;
  if (!empresa || empresa.master) {
    const naoExiste = empresa?.master || (erro instanceof ErroApi && (erro.status === 404 || erro.status === 400));
    return (
      <Pagina>
        {naoExiste ? <EstadoVazio icone="empresa" titulo="Empresa não encontrada" acao={<BotaoLink href="/upp/empresas" variante="outline-primary">Voltar para as empresas</BotaoLink>} /> : <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar a empresa." />}
      </Pagina>
    );
  }
  return (
    <AmbienteAgentesDaEmpresa id={empresa.id} nome={empresa.nome}>
      <div className="u-faixa-cliente" role="alert">
        <Icone nome="alerta" tamanho={20} />
        <p>
          <strong>Você está editando {oQue} do cliente {empresa.nome}.</strong> O cliente vê suas alterações como &quot;Equipe Upp&quot;.
        </p>
      </div>
      {children}
    </AmbienteAgentesDaEmpresa>
  );
}
