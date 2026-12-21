'use client';

import { useMemo } from 'react';
import { useCarregar } from '@/lib/usarCarregar';
import { habilidadesApi } from '../../../../_api/habilidades';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { ehContaUpp } from '../../../../_tipos/acesso';

export type InfoHabilidade = { nome: string; descricao: string; tipo: string };

/**
 * Nome e descrição das habilidades de consulta, iguais aos do catálogo de habilidades (`painel/api/scripts/lib/seed-dados.mjs`, `HABILIDADES`),
 * que é o que a tela Habilidades mostra. Só entram em cena quando a lista da empresa não carrega: a chave técnica nunca aparece na tela.
 */
const HABILIDADES_DE_CONSULTA: Record<string, InfoHabilidade> = {
  consultar_base: { nome: 'Consultar base de conhecimento', descricao: 'Busca trechos nas bases de conhecimento do agente para responder com informação da empresa.', tipo: 'leitura' },
  consultar_contato: { nome: 'Consultar informações do contato', descricao: 'Lê o nome e o telefone do contato da conversa.', tipo: 'leitura' },
  interpretar_datas: { nome: 'Interpretar datas e horas', descricao: 'Entende expressões como "amanhã às 15h" a partir do horário da conversa.', tipo: 'leitura' },
};

/**
 * Nomes das habilidades para o editor do agente (QA de 21/12, achado 4). A etapa Habilidades tirava os nomes da lista de modelos do catálogo
 * do cliente; num agente cujo modelo saiu dessa lista (ex.: "Atendimento geral", que virou rascunho), as habilidades de consulta apareciam
 * com a chave técnica (`consultar_base`...). Agora a fonte é a mesma da tela Habilidades (`GET /tenant/skills`), com os nomes do catálogo
 * como reserva. A conta Upp não tem essa rota (403): fica com a reserva.
 */
export function useNomesHabilidades(): Record<string, InfoHabilidade> {
  const { sessao } = useSessao();
  const upp = ehContaUpp(sessao);
  const carga = useCarregar(
    (s) => (upp ? Promise.resolve(null) : habilidadesApi.listarDaEmpresa(s)).catch((e: unknown) => { if (e instanceof DOMException) throw e; return null; }),
    [sessao.conta.id, upp],
  );
  return useMemo(
    () => ({ ...HABILIDADES_DE_CONSULTA, ...Object.fromEntries((carga.dados?.itens ?? []).map((h) => [h.chave, { nome: h.nome, descricao: h.descricao, tipo: h.tipo }])) }),
    [carga.dados],
  );
}
