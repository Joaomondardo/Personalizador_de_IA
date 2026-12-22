import { z } from 'zod';
import type { AtendimentoDoCanal, ConsultaAtendimentos, LeitorAtendimentos, PaginaAtendimentos } from '../../../application/api/atendimentos-canal.api';
import type { CredenciaisCanal } from '../../../domain/canal';
import type { ClienteUppchannel } from './cliente-uppchannel';
import type { RequisicaoUppchannel } from './mapeamento-uppchannel';

/** Máximo da API (sondagem de 21/12/2026): acima disso ela responde HTTP 500 `FORM_ERROR`. */
export const TAMANHO_PAGINA_ATENDIMENTOS = 100;

/** UTC com `Z` e fração de 1 a 6 dígitos. Sem o `Z` o fuso é desconhecido: recusada, nunca adivinhada. */
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/).transform((t, ctx) => {
  const d = new Date(t);
  if (!Number.isNaN(d.getTime())) return d;
  ctx.addIssue({ code: 'custom', message: 'data inválida' });
  return z.NEVER;
});
const dataOuNada = data.nullish().transform((v) => v ?? null);
const texto = z.string().max(100).nullish().transform((v) => v ?? '');

// O zod descarta o que não está aqui: contato, telefone, `previewUrl`, título e texto de mensagem param neste ponto.
const atendimento = z.object({
  id: z.string().min(1).max(200),
  status: z.string().min(1),
  createdAt: data,
  startAt: dataOuNada,
  endAt: dataOuNada,
  firstResponseAt: dataOuNada,
  lastInteractionDate: dataOuNada,
  updatedAt: dataOuNada,
  departmentId: texto,
  userId: texto,
  channelId: texto,
  botId: texto,
  origin: texto,
  type: texto,
  unreadCount: z.number().int().min(0).nullish().transform((v) => v ?? 0),
});
const envelope = z.object({ items: z.array(atendimento), pageNumber: z.number().int().nullish(), hasMorePages: z.boolean() });

/** `Status`, `CreatedAt.After` e `CreatedAt.Before` são filtros confirmados na v2. Parâmetro desconhecido é ignorado sem erro: não acrescente nenhum sem conferir. */
export function requisicaoListarAtendimentos(c: ConsultaAtendimentos): RequisicaoUppchannel {
  const p = new URLSearchParams({ PageNumber: String(c.pagina), PageSize: String(TAMANHO_PAGINA_ATENDIMENTOS) });
  if (c.status) p.set('Status', c.status);
  if (c.criadoDepois) p.set('CreatedAt.After', c.criadoDepois.toISOString());
  if (c.criadoAntes) p.set('CreatedAt.Before', c.criadoAntes.toISOString());
  return { metodo: 'GET', caminho: `/chat/v2/session?${p.toString()}` };
}

/** `GET /chat/v2/session`. Confere que cada item respeita o filtro pedido, porque a API ignora filtro errado em silêncio. */
export class LeitorAtendimentosUppchannel implements LeitorAtendimentos {
  constructor(
    private readonly credenciais: CredenciaisCanal,
    private readonly cliente: ClienteUppchannel,
  ) {}

  async listar(consulta: ConsultaAtendimentos): Promise<PaginaAtendimentos> {
    const r = await this.cliente.chamar(this.credenciais, requisicaoListarAtendimentos(consulta));
    if (r.status === null) return { ok: false, motivo: r.falhaRede === 'tempo' ? 'tempo_esgotado' : 'sem_resposta' };
    if (r.status === 401 || r.status === 403) return { ok: false, motivo: 'token_invalido' };
    if (r.status < 200 || r.status >= 300) return { ok: false, motivo: `http_${r.status}` };
    const lido = envelope.safeParse(r.corpo);
    if (!lido.success) return { ok: false, motivo: 'formato_inesperado' };
    const { items, pageNumber, hasMorePages } = lido.data;
    const respeita = (i: (typeof items)[number]) =>
      (!consulta.status || i.status === consulta.status) &&
      (!consulta.criadoDepois || i.createdAt >= consulta.criadoDepois) &&
      (!consulta.criadoAntes || i.createdAt <= consulta.criadoAntes);
    if ((pageNumber != null && pageNumber !== consulta.pagina) || !items.every(respeita)) return { ok: false, motivo: 'filtro_ignorado' };
    return { ok: true, temMais: hasMorePages, itens: items.map(paraAtendimento) };
  }
}

function paraAtendimento(i: z.infer<typeof atendimento>): AtendimentoDoCanal {
  return {
    id: i.id,
    status: i.status,
    criadoEm: i.createdAt,
    iniciadoEm: i.startAt,
    terminadoEm: i.endAt,
    primeiraRespostaEm: i.firstResponseAt,
    ultimaInteracaoEm: i.lastInteractionDate,
    atualizadoEm: i.updatedAt,
    equipeId: i.departmentId,
    atendenteId: i.userId,
    canalId: i.channelId,
    temRobo: i.botId !== '',
    origem: i.origin,
    tipo: i.type,
    naoLidas: i.unreadCount,
  };
}
