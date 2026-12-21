import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import { CHAVE_RETENCAO_DIAS, diasEfetivos, normalizarPrazos } from '../../../retencao/application/api/retencao.api';
import type { AtividadeAgentesRepositorio, JanelaAtividade } from '../../application/ports/atividade-agentes-repositorio.port';
import { type AgenteDaEmpresa, type FonteAtividade, HABILIDADE_LER_ATIVIDADE, INDICADORES_POR_FONTE, type IndicadorDe, type Medicao, PERGUNTA_QUEM_PODE } from '../../domain/atividade-agentes';

/** Uma linha por agente e uma com `agent_id` nulo: o total (GROUPING SETS). */
type Linha<F extends FonteAtividade> = { agent_id: string | null } & Record<IndicadorDe<F>, bigint | null>;

function paraMedicao<F extends FonteAtividade>(fonte: F, linhas: Array<Linha<F>>): Medicao<F> {
  const numeros = (l: Linha<F> | undefined) =>
    Object.fromEntries(INDICADORES_POR_FONTE[fonte].map((i) => [i, Number(l?.[i as IndicadorDe<F>] ?? 0)])) as Record<IndicadorDe<F>, number>;
  return {
    total: numeros(linhas.find((l) => l.agent_id === null)),
    porAgente: new Map(linhas.filter((l) => l.agent_id !== null).map((l) => [l.agent_id!, numeros(l)])),
  };
}

function empresaDo(ctx: ContextoAcesso): string {
  if (!ctx.tenantId) throw new Error('Leitura da atividade dos agentes sem empresa no contexto.');
  return ctx.tenantId;
}

@Injectable()
export class AtividadeAgentesPrismaRepository implements AtividadeAgentesRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async agentes(ctx: ContextoAcesso): Promise<AgenteDaEmpresa[]> {
    const chave = JSON.stringify([HABILIDADE_LER_ATIVIDADE]);
    const objetivoDeGestor = JSON.stringify([{ perguntas: [{ id: PERGUNTA_QUEM_PODE }] }]);
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.$queryRaw<Array<{ id: string; nome: string; publicado_desde: Date | null; gestor: boolean; arquivado: boolean }>>`
      SELECT a.id::text AS id, a.nome, a.arquivado_em IS NOT NULL AS arquivado,
             (SELECT min(v.criado_em) FROM agent_versions v WHERE v.agent_id = a.id AND v.tenant_id = a.tenant_id) AS publicado_desde,
             COALESCE(p.execucao -> 'habilidades' @> ${chave}::jsonb, a.rascunho #> '{habilidades,ativas}' @> ${chave}::jsonb, false)
               OR EXISTS (SELECT 1 FROM agent_profiles f WHERE f.id = a.profile_id AND f.objetivos @> ${objetivoDeGestor}::jsonb) AS gestor
        FROM agents a
        LEFT JOIN agent_versions p ON p.id = a.versao_publicada_id AND p.tenant_id = a.tenant_id
       WHERE a.tenant_id = ${empresaDo(ctx)}::uuid
       ORDER BY a.nome, a.id`);
    return linhas.map((l) => ({ id: l.id, nome: l.nome, publicadoDesde: l.publicado_desde, gestor: l.gestor, arquivado: l.arquivado }));
  }

  async rastro(ctx: ContextoAcesso, agenteIds: string[], j: JanelaAtividade): Promise<Medicao<'rastro'>> {
    // Problema é por mensagem, não por linha: reprocessar a mesma mensagem grava outra linha.
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.$queryRaw<Array<Linha<'rastro'>>>`
      SELECT agent_id::text AS agent_id,
             count(DISTINCT (canal_tipo, conversa_id)) FILTER (WHERE categoria IN ('respondido', 'encerrado')) AS conversas_atendidas,
             count(DISTINCT (agent_id, canal_tipo, mensagem_id))
               FILTER (WHERE status = 'falha' OR categoria IN ('falha', 'acao_nao_confirmada', 'execucao_interrompida')) AS problemas
        FROM execution_traces
       WHERE tenant_id = ${empresaDo(ctx)}::uuid AND agent_id = ANY(${agenteIds}::uuid[])
         AND criado_em >= ${j.de} AND criado_em < ${j.ate}
         ${j.comSimulados ? Prisma.empty : Prisma.sql`AND canal_tipo <> 'simulado'`}
       GROUP BY GROUPING SETS ((agent_id), ())`);
    return paraMedicao('rastro', linhas);
  }

  async acoes(ctx: ContextoAcesso, agenteIds: string[], j: JanelaAtividade): Promise<Medicao<'acoes'>> {
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.$queryRaw<Array<Linha<'acoes'>>>`
      SELECT agent_id::text AS agent_id,
             count(*) FILTER (WHERE acao = 'transferir_atendimento') AS transferencias,
             count(*) FILTER (WHERE acao = 'concluir_atendimento') AS conclusoes,
             count(*) FILTER (WHERE acao = 'criar_card_crm') AS cards_criados
        FROM action_logs
       WHERE tenant_id = ${empresaDo(ctx)}::uuid AND agent_id = ANY(${agenteIds}::uuid[])
         AND criado_em >= ${j.de} AND criado_em < ${j.ate}
         AND modo = 'PRODUCAO' AND sucesso AND acao IN ('transferir_atendimento', 'concluir_atendimento', 'criar_card_crm')
         ${j.comSimulados ? Prisma.empty : Prisma.sql`AND NOT simulada`}
       GROUP BY GROUPING SETS ((agent_id), ())`);
    return paraMedicao('acoes', linhas);
  }

  async consumo(ctx: ContextoAcesso, agenteIds: string[], j: JanelaAtividade): Promise<Medicao<'consumo'>> {
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.$queryRaw<Array<Linha<'consumo'>>>`
      SELECT agent_id::text AS agent_id, sum(tokens_entrada::bigint + tokens_saida)::bigint AS tokens_ia
        FROM token_audits
       WHERE tenant_id = ${empresaDo(ctx)}::uuid AND agent_id = ANY(${agenteIds}::uuid[])
         AND criado_em >= ${j.de} AND criado_em < ${j.ate}
         AND modo = 'PRODUCAO' AND origem = 'agente'
         ${j.comSimulados ? Prisma.empty : Prisma.sql`AND NOT demonstracao`}
       GROUP BY GROUPING SETS ((agent_id), ())`);
    return paraMedicao('consumo', linhas);
  }

  async diasDeGuarda(ctx: ContextoAcesso): Promise<Record<FonteAtividade, number>> {
    const s = await this.prisma.executar(ctx, undefined, (tx) => tx.setting.findUnique({ where: { chave: CHAVE_RETENCAO_DIAS } }));
    const prazos = normalizarPrazos(s?.valor ?? null);
    return {
      rastro: diasEfetivos('execution_traces', prazos.rastro),
      acoes: diasEfetivos('action_logs', prazos.acoes),
      consumo: diasEfetivos('token_audits', prazos.consumo),
    };
  }
}
