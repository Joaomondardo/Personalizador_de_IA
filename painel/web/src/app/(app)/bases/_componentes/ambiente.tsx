'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { basesApi, basesApiDe, type BasesApi } from '../../../_api/bases';

export interface AmbienteBases {
  api: BasesApi;
  /** Endereço da lista; cada base fica em `${raiz}/:id`. */
  raiz: string;
  /** Empresa aberta pela equipe Upp; `null` quando é o cliente nas próprias bases. */
  empresa: { id: string; nome: string } | null;
}

/** Sem provedor em volta, é o cliente: as telas dele não precisam saber que este ambiente existe. */
const Ambiente = createContext<AmbienteBases>({ api: basesApi, raiz: '/bases', empresa: null });

export const useAmbienteBases = () => useContext(Ambiente);

/** As telas de base, na Área da Upp, para uma empresa (DEV-361): rotas, endereços e textos passam a ser os dela. */
export function AmbienteBasesDaEmpresa({ id, nome, children }: { id: string; nome: string; children: ReactNode }) {
  const valor = useMemo<AmbienteBases>(() => ({ api: basesApiDe(id), raiz: `/upp/empresas/${id}/bases`, empresa: { id, nome } }), [id, nome]);
  return <Ambiente.Provider value={valor}>{children}</Ambiente.Provider>;
}
