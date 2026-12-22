'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { listaDeAgentesApi, listaDeAgentesApiDe, type ListaDeAgentesApi } from '../../../_api/agentes';

export interface AmbienteAgentes {
  api: ListaDeAgentesApi;
  /** Endereço da lista; o editor de cada agente fica em `${raiz}/:id`. */
  raiz: string;
  /** Empresa aberta pela equipe Upp; `null` quando é o cliente nos próprios agentes. */
  empresa: { id: string; nome: string; acessoHabilitado: boolean } | null;
  /** O editor e o histórico existem em `raiz`? Sem eles, a lista não mostra link nenhum e não sai dela ao criar ou duplicar. */
  temEditor: boolean;
}

/** Sem provedor em volta, é o cliente: as telas dele não precisam saber que este ambiente existe. */
const Ambiente = createContext<AmbienteAgentes>({ api: listaDeAgentesApi, raiz: '/agentes', empresa: null, temEditor: true });

export const useAmbienteAgentes = () => useContext(Ambiente);

/** A lista de agentes, na Área da Upp, para uma empresa (DEV-361, entrega 10): rotas, endereços e textos passam a ser os dela. */
export function AmbienteAgentesDaEmpresa({ id, nome, acessoHabilitado, temEditor = false, children }: { id: string; nome: string; acessoHabilitado: boolean; temEditor?: boolean; children: ReactNode }) {
  const valor = useMemo<AmbienteAgentes>(
    () => ({ api: listaDeAgentesApiDe(id), raiz: `/upp/empresas/${id}/agentes`, empresa: { id, nome, acessoHabilitado }, temEditor }),
    [id, nome, acessoHabilitado, temEditor],
  );
  return <Ambiente.Provider value={valor}>{children}</Ambiente.Provider>;
}
