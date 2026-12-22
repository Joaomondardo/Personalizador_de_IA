/** Uppchannel falso no nível do HTTP, com as regras vistas na sondagem de 21/12/2026. Nada sai para a rede. */
export interface SessaoFalsa {
  id: string;
  status: string;
  createdAt: string;
  endAt?: string | null;
  [campo: string]: unknown;
}

const ENUM_STATUS = ['UNDEFINED', 'STARTED', 'PENDING', 'IN_PROGRESS', 'COMPLETED', 'HIDDEN'];

export class UppchannelFalso {
  sessoes: SessaoFalsa[] = [];
  pedidos: URLSearchParams[] = [];
  /** Resposta especial para um pedido (a partir de 1); sem ela, a resposta normal. */
  desvio?: (numero: number, p: URLSearchParams) => Response | Error | Promise<Response> | undefined;

  readonly fetch = (async (endereco: string, init: RequestInit) => {
    const url = new URL(endereco);
    if (url.hostname !== 'uppchannel.exemplo.test' || init.method !== 'GET' || url.pathname !== '/chat/v2/session') throw new Error(`chamada fora do esperado: ${init.method} ${url.pathname}`);
    const p = url.searchParams;
    this.pedidos.push(p);
    const especial = await this.desvio?.(this.pedidos.length, p);
    if (especial instanceof Error) throw especial;
    if (especial) return especial;
    const tamanho = Number(p.get('PageSize') ?? 15);
    const status = p.get('Status');
    if (tamanho > 100 || (status && !ENUM_STATUS.includes(status))) return new Response(JSON.stringify({ key: 'FORM_ERROR' }), { status: 500 });
    const [depois, antes] = [p.get('CreatedAt.After'), p.get('CreatedAt.Before')];
    const todas = this.sessoes
      .filter((s) => (!status || s.status === status) && (!depois || Date.parse(s.createdAt) >= Date.parse(depois)) && (!antes || Date.parse(s.createdAt) <= Date.parse(antes)))
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const pagina = Number(p.get('PageNumber') ?? 1);
    const items = todas.slice((pagina - 1) * tamanho, pagina * tamanho);
    return new Response(JSON.stringify({ items, totalItems: todas.length, pageNumber: pagina, pageSize: tamanho, hasMorePages: todas.length > pagina * tamanho }), { status: 200 });
  }) as unknown as typeof fetch;
}

let sequencia = 0;
/** Com contato, telefone, endereço e texto fictícios, para provar que nada disso é gravado. */
export function sessao(x: Partial<SessaoFalsa> & { createdAt: string }): SessaoFalsa {
  sequencia += 1;
  const fim = x.endAt === undefined ? x.createdAt : x.endAt;
  return {
    id: `s-${sequencia}`, status: fim ? 'COMPLETED' : 'PENDING', startAt: x.createdAt, firstResponseAt: null, lastInteractionDate: x.createdAt, updatedAt: x.createdAt,
    departmentId: 'e1', userId: null, botId: 'b1', channelId: 'c1', origin: 'Contato', type: 'INDIVIDUAL', unreadCount: 0, timeWait: '00:10:00',
    contactId: 'CONTATO-SECRETO', contactDetails: { name: 'NOME-SECRETO', phonenumber: '+55|48999990000' }, previewUrl: 'https://x.test/URL-SECRETA',
    lastMessageText: 'TEXTO-SECRETO', title: 'NOME-SECRETO', ...x, endAt: fim,
  };
}
