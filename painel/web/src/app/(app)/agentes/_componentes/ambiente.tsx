'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { agentesApi, agentesApiDe, type AgentesApi } from '../../../_api/agentes';
import { catalogoCanalApi, catalogoCanalApiDe, catalogoCrmApi, catalogoCrmApiDe } from '../../../_api/catalogo-canal';
import { dadosEmpresaApi, produtosApi, produtosApiDe } from '../../../_api/empresas';
import { habilidadesApi } from '../../../_api/habilidades';
import { produtosNaBaseApi } from '../../../_api/produtos-na-base';
import { semTokenUppchannel, semTokenUppchannelDe } from '../../../_api/integracao';
import { testeApi, testeApiDe, type TesteApi } from '../../../_api/teste';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { AmbienteBasesDaEmpresa } from '../../bases/_componentes/ambiente';

interface Ambiente {
  api: AgentesApi;
  teste: TesteApi;
  dadosEmpresa: ReturnType<typeof dadosEmpresaApi>;
  produtos: typeof produtosApi;
  /** Onde vale o texto de produtos e serviços: no cadastro ou na base (DEV-363). */
  estadoDosProdutos: typeof produtosNaBaseApi.atual;
  habilidades: typeof habilidadesApi.listarDaEmpresa;
  canal: typeof catalogoCanalApi;
  crm: typeof catalogoCrmApi;
  /** A empresa está sem o token do Uppchannel? */
  semToken: typeof semTokenUppchannel;
  /** Endereço da lista; cada agente fica em `${raiz}/:id`. As bases têm o ambiente delas (`useAmbienteBases`). */
  raiz: string;
  /** Onde os dados da empresa são editados. */
  linkDaEmpresa: { href: string; rotulo: string };
  /** Tela Integração. `null` na Área da Upp: o token é só do cliente. */
  rotaIntegracao: string | null;
  /** Empresa aberta pela equipe Upp; `null` quando é o cliente nos próprios agentes. */
  empresa: { id: string; nome: string } | null;
}

/** "a sua empresa" vira "a empresa do cliente" (e o mesmo com "equipe"): os textos das telas falam com o cliente. Textos aprovados pelo João em 21/12. */
export const falarComAUpp = (texto: string) => texto.replace(/([Ss])ua (empresa|equipe)/g, (_t, s: string, n: string) => (s === 'S' ? `A ${n} do cliente` : `${n} do cliente`));

/** Sem provedor em volta, é o cliente: as telas dele não precisam saber que este ambiente existe. */
const DO_CLIENTE: Ambiente = {
  api: agentesApi,
  teste: testeApi,
  dadosEmpresa: dadosEmpresaApi(),
  produtos: produtosApi,
  estadoDosProdutos: produtosNaBaseApi.atual,
  habilidades: habilidadesApi.listarDaEmpresa,
  canal: catalogoCanalApi,
  crm: catalogoCrmApi,
  semToken: semTokenUppchannel,
  raiz: '/agentes',
  linkDaEmpresa: { href: '/empresa', rotulo: 'Abrir Sobre a empresa' },
  rotaIntegracao: '/integracao',
  empresa: null,
};
const Contexto = createContext<Ambiente>(DO_CLIENTE);

/** `falar`: o texto que fala com o cliente, ajustado quando quem lê é a Upp. `empresaId` e `nomeDaEmpresa`: a dona dos agentes na tela. Para o cliente, a conta da sessão; para a Upp, a empresa aberta. */
export function useAmbienteAgentes() {
  const ambiente = useContext(Contexto);
  const { conta } = useSessao().sessao;
  const { id, nome } = ambiente.empresa ?? conta;
  return useMemo(() => ({ ...ambiente, empresaId: id, nomeDaEmpresa: nome, falar: ambiente.empresa ? falarComAUpp : (texto: string) => texto }), [ambiente, id, nome]);
}

/** As telas de agente, e as de base, na Área da Upp, para uma empresa (DEV-361): rotas, endereços e textos passam a ser os dela. */
export function AmbienteAgentesDaEmpresa({ id, nome, children }: { id: string; nome: string; children: ReactNode }) {
  const valor = useMemo<Ambiente>(
    () => ({
      api: agentesApiDe(id),
      teste: testeApiDe(id),
      dadosEmpresa: dadosEmpresaApi(id),
      produtos: produtosApiDe(id),
      estadoDosProdutos: (sinal) => produtosNaBaseApi.obter(id, sinal),
      habilidades: (sinal) => habilidadesApi.listarDaEmpresa(sinal, id),
      canal: catalogoCanalApiDe(id),
      crm: catalogoCrmApiDe(id),
      semToken: (sinal) => semTokenUppchannelDe(id, sinal),
      raiz: `/upp/empresas/${id}/agentes`,
      linkDaEmpresa: { href: `/upp/empresas/${id}?aba=dados`, rotulo: 'Abrir os dados da empresa' },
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
