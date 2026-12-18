import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { FalhasRepositorio, FalhaRegistro, FiltroFalhas, NovaFalha, PaginaFalhas } from '../../application/ports/falhas-repositorio.port';
import { FOLGA_REPROCESSO_PRESO_MS, type StatusFalha } from '../../domain/falha-mensagem';

interface LinhaFalha {
  id: string;
  agent_id: string;
  canal_tipo: string;
  conversa_id: string;
  mensagem_id: string;
  versao_id: string;
  codigo_falha: string;
  status: string;
  tentativas_reprocesso: number;
  criado_em: Date;
  expira_em: Date;
}

const paraRegistro = (l: LinhaFalha): FalhaRegistro => ({
  id: l.id,
  agenteId: l.agent_id,
  canalTipo: l.canal_tipo,
  conversaId: l.conversa_id,
  mensagemId: l.mensagem_id,
  versaoId: l.versao_id,
  codigo: l.codigo_falha,
  status: l.status as StatusFalha,
  tentativasReprocesso: l.tentativas_reprocesso,
  criadoEm: l.criado_em,
  expiraEm: l.expira_em,
});

/** O cursor guarda o instante com microssegundos (o `Date` do JS só tem milissegundos e repetiria ou pularia linhas). */
const lerCursor = (cursor: string | undefined): { instante: string; id: string } | null => {
  if (!cursor) return null;
  try {
    const [instante, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
    return instante && id && /^[0-9a-f-]{36}$/i.test(id) && !Number.isNaN(Date.parse(instante)) ? { instante, id } : null;
  } catch {
    return null;
  }
};

/** Nenhuma consulta daqui devolve `payload_cifrado`, exceto `iniciarReprocesso`. */
@Injectable()
export class FalhasPrismaRepository implements FalhasRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async registrar(ctx: ContextoAcesso, f: NovaFalha): Promise<void> {
    await this.prisma.comContexto(ctx, (tx) => tx.$executeRaw`
      INSERT INTO failed_messages (tenant_id, agent_id, canal_tipo, conversa_id, mensagem_id, versao_id, codigo_falha, payload_cifrado, expira_em)
      VALUES (${f.tenantId}::uuid, ${f.agenteId}::uuid, ${f.canalTipo}, ${f.conversaId}, ${f.mensagemId}, ${f.versaoId}::uuid, ${f.codigo},
              ${f.payloadCifrado}, ${f.expiraEm}::timestamptz)
      ON CONFLICT (tenant_id, agent_id, canal_tipo, mensagem_id) DO UPDATE SET
        status = CASE WHEN failed_messages.expira_em > now() THEN 'PENDENTE' ELSE 'EXPIRADA' END,
        payload_cifrado = CASE WHEN failed_messages.expira_em > now() THEN EXCLUDED.payload_cifrado ELSE NULL END,
        codigo_falha = EXCLUDED.codigo_falha, versao_id = EXCLUDED.versao_id, atualizado_em = now()
      WHERE failed_messages.status = 'REPROCESSANDO' AND ${f.reprocesso}::boolean`);
  }

  async concluirReprocesso(ctx: ContextoAcesso, agenteId: string, canalTipo: string, mensagemId: string): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.comContexto(ctx, (tx) => tx.$executeRaw`
      UPDATE failed_messages SET status = 'REPROCESSADA', atualizado_em = now()
      WHERE tenant_id = ${tenantId}::uuid AND agent_id = ${agenteId}::uuid AND canal_tipo = ${canalTipo} AND mensagem_id = ${mensagemId}
        AND status = 'REPROCESSANDO'`);
  }

  listar(ctx: ContextoAcesso, filtro: FiltroFalhas, t?: TransacaoCtx): Promise<PaginaFalhas> {
    const tenantId = ctx.exigirTenant();
    const cursor = lerCursor(filtro.cursor);
    return this.prisma.executar(ctx, t, async (tx) => {
      const linhas = await tx.$queryRaw<Array<LinhaFalha & { cursor_instante: string }>>`
        SELECT id::text AS id, agent_id::text AS agent_id, canal_tipo, conversa_id, mensagem_id, versao_id::text AS versao_id, codigo_falha,
               status, tentativas_reprocesso, criado_em, expira_em,
               to_char(criado_em AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_instante
        FROM failed_messages
        WHERE tenant_id = ${tenantId}::uuid
          AND (${filtro.agenteId ?? null}::uuid IS NULL OR agent_id = ${filtro.agenteId ?? null}::uuid)
          AND (${filtro.status ?? null}::text IS NULL OR status = ${filtro.status ?? null}::text)
          AND (${cursor?.instante ?? null}::timestamptz IS NULL OR (criado_em, id) < (${cursor?.instante ?? null}::timestamptz, ${cursor?.id ?? null}::uuid))
        ORDER BY criado_em DESC, id DESC
        LIMIT ${filtro.limite + 1}::int`;
      const pagina = linhas.slice(0, filtro.limite);
      const ultima = pagina[pagina.length - 1];
      const temMais = linhas.length > filtro.limite;
      return {
        itens: pagina.map(paraRegistro),
        proximoCursor: temMais && ultima ? Buffer.from(`${ultima.cursor_instante}|${ultima.id}`).toString('base64url') : null,
      };
    });
  }

  obter(ctx: ContextoAcesso, falhaId: string, t?: TransacaoCtx): Promise<FalhaRegistro | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const r = await tx.$queryRaw<LinhaFalha[]>`
        SELECT id::text AS id, agent_id::text AS agent_id, canal_tipo, conversa_id, mensagem_id, versao_id::text AS versao_id, codigo_falha,
               status, tentativas_reprocesso, criado_em, expira_em
        FROM failed_messages WHERE id = ${falhaId}::uuid AND tenant_id = ${tenantId}::uuid`;
      return r[0] ? paraRegistro(r[0]) : null;
    });
  }

  iniciarReprocesso(ctx: ContextoAcesso, falhaId: string, autorId: string | null, t: TransacaoCtx): Promise<{ falha: FalhaRegistro; payloadCifrado: string | null } | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      // O FOR UPDATE do CTE serializa pedidos simultâneos: o segundo espera, relê o status e não encontra mais PENDENTE.
      const r = await tx.$queryRaw<Array<LinhaFalha & { texto_cifrado: string | null }>>`
        WITH alvo AS (
          SELECT id, payload_cifrado FROM failed_messages
          WHERE id = ${falhaId}::uuid AND tenant_id = ${tenantId}::uuid AND status = 'PENDENTE' AND expira_em > now()
          FOR UPDATE)
        UPDATE failed_messages f SET status = 'REPROCESSANDO', tentativas_reprocesso = f.tentativas_reprocesso + 1, payload_cifrado = NULL,
               reprocessado_em = now(), reprocessado_por = ${autorId}::uuid, atualizado_em = now()
        FROM alvo WHERE f.id = alvo.id
        RETURNING f.id::text AS id, f.agent_id::text AS agent_id, f.canal_tipo, f.conversa_id, f.mensagem_id, f.versao_id::text AS versao_id,
                  f.codigo_falha, f.status, f.tentativas_reprocesso, f.criado_em, f.expira_em, alvo.payload_cifrado AS texto_cifrado`;
      return r[0] ? { falha: paraRegistro(r[0]), payloadCifrado: r[0].texto_cifrado } : null;
    });
  }

  descartar(ctx: ContextoAcesso, falhaId: string, t: TransacaoCtx): Promise<FalhaRegistro | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const r = await tx.$queryRaw<LinhaFalha[]>`
        UPDATE failed_messages SET status = 'DESCARTADA', payload_cifrado = NULL, atualizado_em = now()
        WHERE id = ${falhaId}::uuid AND tenant_id = ${tenantId}::uuid AND status = 'PENDENTE' AND expira_em > now()
        RETURNING id::text AS id, agent_id::text AS agent_id, canal_tipo, conversa_id, mensagem_id, versao_id::text AS versao_id,
                  codigo_falha, status, tentativas_reprocesso, criado_em, expira_em`;
      return r[0] ? paraRegistro(r[0]) : null;
    });
  }

  expirarVencidas(ctx: ContextoAcesso): Promise<number> {
    const tenantId = ctx.tenantId;
    return this.prisma.comContexto(ctx, (tx) => tx.$executeRaw`
      UPDATE failed_messages SET status = 'EXPIRADA', payload_cifrado = NULL, atualizado_em = now()
      WHERE (${tenantId}::uuid IS NULL OR tenant_id = ${tenantId}::uuid)
        AND (
          (status = 'PENDENTE' AND expira_em <= now())
          -- Reprocesso que nunca voltou (o job terminou em FALHOU ou foi CANCELADO): já sem texto, só encerra o estado. A folga evita
          -- rotular como EXPIRADA um reprocesso ainda em andamento (tentativas com espera) quando o prazo original acaba.
          OR (status = 'REPROCESSANDO' AND expira_em <= now() - make_interval(secs => ${FOLGA_REPROCESSO_PRESO_MS / 1000}::int))
        )`);
  }
}
