'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { agentesApi, agentesApiDe, type AgentesApi } from '../../../_api/agentes';
import { catalogoCanalApi, catalogoCanalApiDe, catalogoCrmApi, catalogoCrmApiDe } from '../../../_api/catalogo-canal';
import { dadosEmpresaApi, produtosApi, produtosApiDe } from '../../../_api/empresas';
import { habilidadesApi } from '../../../_api/habilidades';
import { semTokenUppchannel, semTokenUppchannelDe } from '../../../_api/integracao';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { AmbienteBasesDaEmpresa } from '../../bases/_componentes/ambiente';

interface Ambiente {
  api: AgentesApi;
  dadosEmpresa: ReturnType<typeof dadosEmpresaApi>;
  produtos: typeof produtosApi;
  habilidades: typeof habilidadesApi.listarDaEmpresa;
  canal: typeof catalogoCanalApi;
  crm: typeof catalogoCrmApi;
  /** A empresa está sem o token do Uppchannel? */
  semToken: typeof semTokenUppchannel;
  /** Endereço da lista; cada agente fica em `${raiz}/:id`. As bases têm o ambiente delas (`useAmbienteBases`). */
  raiz: string;
  rotaDadosDaEmpresa: string;
  /** Tela Integração. `null` na Área da Upp: o token é só do cliente. */
  rotaIntegracao: string | null;
  /** Empresa aberta pela equipe Upp; `null` quando é o cliente nos próprios agentes. */
  empresa: { id: string; nome: string } | null;
}

/** Sem provedor em volta, é o cliente: as telas dele não precisam saber que este ambiente existe. */
const DO_CLIENTE: Ambiente = {
  api: agentesApi,
  dadosEmpresa: dadosEmpresaApi(),
  produtos: produtosApi,
  habilidades: habilidadesApi.listarDaEmpresa,
  canal: catalogoCanalApi,
  crm: catalogoCrmApi,
  semToken: semTokenUppchannel,
  raiz: '/agentes',
  rotaDadosDaEmpresa: '/empresa',
  rotaIntegracao: '/integracao',
  empresa: null,
};
const Contexto = createContext<Ambiente>(DO_CLIENTE);

/** `empresaId` e `nomeDaEmpresa`: a dona dos agentes na tela. Para o cliente, a conta da sessão; para a Upp, a empresa aberta. */
export function useAmbienteAgentes() {
  const ambiente = useContext(Contexto);
  const { conta } = useSessao().sessao;
  const { id, nome } = ambiente.empresa ?? conta;
  return useMemo(() => ({ ...ambiente, empresaId: id, nomeDaEmpresa: nome }), [ambiente, id, nome]);
}

/** As telas de agente, e as de base, na Área da Upp, para uma empresa (DEV-361): rotas, endereços e textos passam a ser os dela. */
export function AmbienteAgentesDaEmpresa({ id, nome, children }: { id: string; nome: string; children: ReactNode }) {
  const valor = useMemo<Ambiente>(
    () => ({
      api: agentesApiDe(id),
      dadosEmpresa: dadosEmpresaApi(id),
      produtos: produtosApiDe(id),
      habilidades: (sinal) => habilidadesApi.listarDaEmpresa(sinal, id),
      canal: catalogoCanalApiDe(id),
      crm: catalogoCrmApiDe(id),
      semToken: (sinal) => semTokenUppchannelDe(id, sinal),
      raiz: `/upp/empresas/${id}/agentes`,
      rotaDadosDaEmpresa: `/upp/empresas/${id}?aba=dados`,
      rotaIntegracao: null,
      empresa: { id, nome },
    }),
    [id, nome],
  );
  return (
    <Contexto.Provider value={valor}>
      <AmbienteBasesDaEmpresa id={id} nome={nome}>
        {children}
      </AmbienteBasesDaEmpresa>
    </Contexto.Provider>
  );
}
