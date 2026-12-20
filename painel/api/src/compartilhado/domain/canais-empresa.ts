// Canais de contato da EMPRESA (Frente H, item 2; tela "Sobre a empresa"). Funções puras. Todos os campos são opcionais e cada um tem o
// seu lugar (nada de texto livre único). O agente passa esses canais quando o contato pede ("quero falar com um vendedor", "qual o endereço?").
// PROPOSTA (aguarda aprovação do João): telefone e WhatsApp brasileiros (DDD + número); e-mail e site conferidos; endereço em partes;
// redes Instagram, Facebook, TikTok, LinkedIn e até 3 "outras" (nome e link).

export interface EnderecoEmpresa {
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  /** Sigla do estado (ex.: SP). */
  uf: string;
  /** Só os 8 dígitos. */
  cep: string;
}

export interface OutraRedeEmpresa {
  nome: string;
  link: string;
}

export interface CanaisEmpresa {
  /** Só os dígitos, com DDD (10 ou 11). */
  telefone: string;
  whatsapp: string;
  email: string;
  site: string;
  endereco: EnderecoEmpresa;
  instagram: string;
  facebook: string;
  tiktok: string;
  linkedin: string;
  outras: OutraRedeEmpresa[];
}

/** O que chega da tela: tudo opcional (o que falta vale vazio). */
export type EntradaCanais = Partial<Omit<CanaisEmpresa, 'endereco' | 'outras'>> & { endereco?: Partial<EnderecoEmpresa>; outras?: Array<Partial<OutraRedeEmpresa>> };

export interface ProblemaCanal {
  campo: string;
  mensagem: string;
}

export const MAXIMO_OUTRAS_REDES = 3;
export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'] as const;

/** Limites de tamanho (caracteres), os mesmos na tela. */
export const LIMITES_CANAIS = { email: 120, site: 200, rede: 200, rua: 120, numero: 20, complemento: 80, bairro: 80, cidade: 80, nomeRede: 40 } as const;

// PROPOSTA de textos (aguardam aprovação do João).
export const MENSAGENS_CANAIS = {
  telefone: 'Informe o DDD e o número, com 10 ou 11 dígitos.',
  email: 'Confira o e-mail. Ex.: contato@empresa.com.br',
  link: 'Confira o endereço. Ex.: https://www.empresa.com.br',
  // PROPOSTA (texto para a Upp): QA 19/12.
  instagram: 'Confira o perfil. Ex.: @boaobra ou instagram.com/boaobra',
  uf: 'Use a sigla do estado. Ex.: SP',
  cep: 'O CEP tem 8 dígitos.',
  longo: (maximo: number) => `Use no máximo ${maximo} caracteres.`,
  outraIncompleta: 'Informe o nome e o link da rede.',
  muitasOutras: `Use no máximo ${MAXIMO_OUTRAS_REDES} outras redes.`,
} as const;

export const ENDERECO_VAZIO: EnderecoEmpresa = { rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', cep: '' };
export const CANAIS_VAZIOS: CanaisEmpresa = { telefone: '', whatsapp: '', email: '', site: '', endereco: ENDERECO_VAZIO, instagram: '', facebook: '', tiktok: '', linkedin: '', outras: [] };

const REDES = ['instagram', 'facebook', 'tiktok', 'linkedin'] as const;
const CAMPOS_ENDERECO = ['rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'cep'] as const;
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

const texto = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
const digitos = (v: unknown) => texto(v).replace(/\D/g, '');

/** Link http(s) com host que tem ponto. Sem esquema, vale https. Devolve a forma guardada ou `null` se inválido. */
export function normalizarLink(valor: string): string | null {
  const v = valor.trim();
  if (!v) return '';
  const comEsquema = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  try {
    const url = new URL(comEsquema);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.') || /\s/.test(v)) return null;
    return url.pathname === '/' && !url.search && !url.hash ? url.origin : url.toString();
  } catch {
    return null;
  }
}

/**
 * Perfil do Instagram. Aceita "@perfil", "perfil", "instagram.com/perfil" e "https://www.instagram.com/perfil/" e guarda
 * "https://www.instagram.com/perfil". Usuário: letras, números, ponto e _, de 1 a 30 caracteres. `''` se vazio; `null` se inválido.
 */
export function normalizarInstagram(valor: string): string | null {
  const v = valor.trim();
  if (!v) return '';
  const doLink = /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([^/?#\s]+)\/?(?:[?#].*)?$/i.exec(v);
  if (!doLink && /instagram\.com/i.test(v)) return null;
  const usuario = doLink ? doLink[1]! : v.replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(usuario) ? `https://www.instagram.com/${usuario}` : null;
}

/** Telefone brasileiro: 10 ou 11 dígitos com DDD; aceita +55 na frente (que sai). */
export function normalizarTelefone(valor: string): string | null {
  let d = digitos(valor);
  if (!d) return '';
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  if (d[0] === '0' || d[2] === '0') return null;
  return d;
}

/** "(11) 98888-7777" ou "(11) 3333-4444". */
export function formatarTelefone(d: string): string {
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

export const formatarCep = (d: string) => (d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : d);

/**
 * Confere e normaliza os canais. Devolve os problemas por campo (`canais.telefone`, `canais.endereco.cep`, `canais.outras.0.link`...) e a
 * forma guardada (só dígitos no telefone e no CEP, links com https, UF em maiúsculas, outras redes vazias descartadas).
 */
export function conferirCanais(entrada: EntradaCanais, opcoes: { lendoGuardado?: boolean } = {}): { canais: CanaisEmpresa; problemas: ProblemaCanal[] } {
  const problemas: ProblemaCanal[] = [];
  const erro = (campo: string, mensagem: string) => problemas.push({ campo: `canais.${campo}`, mensagem });
  const limite = (campo: string, v: string, max: number) => {
    if (v.length > max) erro(campo, MENSAGENS_CANAIS.longo(max));
  };
  const canais: CanaisEmpresa = { ...CANAIS_VAZIOS, endereco: { ...ENDERECO_VAZIO }, outras: [] };

  for (const campo of ['telefone', 'whatsapp'] as const) {
    const n = normalizarTelefone(texto(entrada[campo]));
    if (n === null) erro(campo, MENSAGENS_CANAIS.telefone);
    else canais[campo] = n;
  }

  const email = texto(entrada.email).toLowerCase();
  if (email && !EMAIL.test(email)) erro('email', MENSAGENS_CANAIS.email);
  limite('email', email, LIMITES_CANAIS.email);
  canais.email = email;

  const links: Array<[(typeof REDES)[number] | 'site', number]> = [['site', LIMITES_CANAIS.site], ...REDES.map((r) => [r, LIMITES_CANAIS.rede] as [(typeof REDES)[number], number])];
  for (const [campo, max] of links) {
    const bruto = texto(entrada[campo]);
    // Instagram tem regra própria; o que já estava guardado antes dela (link qualquer) continua legível.
    const n = campo === 'instagram' ? (normalizarInstagram(bruto) ?? (opcoes.lendoGuardado ? normalizarLink(bruto) : null)) : normalizarLink(bruto);
    if (n === null) erro(campo, campo === 'instagram' ? MENSAGENS_CANAIS.instagram : MENSAGENS_CANAIS.link);
    else {
      limite(campo, n, max);
      canais[campo] = n;
    }
  }

  const e: Partial<EnderecoEmpresa> = entrada.endereco ?? {};
  for (const campo of CAMPOS_ENDERECO) canais.endereco[campo] = texto(e[campo]);
  canais.endereco.uf = canais.endereco.uf.toUpperCase();
  canais.endereco.cep = digitos(e.cep);
  if (canais.endereco.uf && !(UFS as readonly string[]).includes(canais.endereco.uf)) erro('endereco.uf', MENSAGENS_CANAIS.uf);
  if (canais.endereco.cep && canais.endereco.cep.length !== 8) erro('endereco.cep', MENSAGENS_CANAIS.cep);
  for (const campo of ['rua', 'numero', 'complemento', 'bairro', 'cidade'] as const) limite(`endereco.${campo}`, canais.endereco[campo], LIMITES_CANAIS[campo]);

  const outras = (Array.isArray(entrada.outras) ? entrada.outras : []).map((o) => ({ nome: texto(o?.nome), link: texto(o?.link) })).filter((o) => o.nome || o.link);
  if (outras.length > MAXIMO_OUTRAS_REDES) erro('outras', MENSAGENS_CANAIS.muitasOutras);
  outras.slice(0, MAXIMO_OUTRAS_REDES).forEach((o, i) => {
    if (!o.nome || !o.link) {
      erro(`outras.${i}.${o.nome ? 'link' : 'nome'}`, MENSAGENS_CANAIS.outraIncompleta);
      return;
    }
    limite(`outras.${i}.nome`, o.nome, LIMITES_CANAIS.nomeRede);
    const n = normalizarLink(o.link);
    if (n === null) erro(`outras.${i}.link`, MENSAGENS_CANAIS.link);
    else {
      limite(`outras.${i}.link`, n, LIMITES_CANAIS.rede);
      canais.outras.push({ nome: o.nome, link: n });
    }
  });
  return { canais, problemas };
}

export function canaisVazios(c: CanaisEmpresa | null): boolean {
  if (!c) return true;
  return !(c.telefone || c.whatsapp || c.email || c.site || REDES.some((r) => c[r]) || CAMPOS_ENDERECO.some((k) => c.endereco[k]) || c.outras.length);
}

/** Lê os canais guardados (JSON do banco). Tolerante: o que não confere vira `null`, nunca erro. Sem nenhum canal também é `null`. */
export function lerCanaisEmpresa(valor: unknown): CanaisEmpresa | null {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return null;
  const { canais, problemas } = conferirCanais(valor as EntradaCanais, { lendoGuardado: true });
  return problemas.length || canaisVazios(canais) ? null : canais;
}

/** Texto canônico (hash e comparação). `null` e "tudo vazio" são iguais. */
export function canaisCanonico(c: CanaisEmpresa | null): string {
  if (canaisVazios(c)) return '';
  const x = c!;
  return JSON.stringify([x.telefone, x.whatsapp, x.email, x.site, CAMPOS_ENDERECO.map((k) => x.endereco[k]), REDES.map((r) => x[r]), x.outras.map((o) => [o.nome, o.link])]);
}

export const canaisIguais = (a: CanaisEmpresa | null, b: CanaisEmpresa | null) => canaisCanonico(a) === canaisCanonico(b);

/** Endereço em uma linha: "Rua X, 123, sala 4 - Centro, São Paulo/SP, CEP 01001-000". */
export function enderecoEmTexto(e: EnderecoEmpresa): string {
  const ruaNumero = [e.rua, e.numero, e.complemento].filter(Boolean).join(', ');
  const cidadeUf = [e.cidade, e.uf].filter(Boolean).join('/');
  const partes = [[ruaNumero, e.bairro].filter(Boolean).join(' - '), cidadeUf, e.cep ? `CEP ${formatarCep(e.cep)}` : ''].filter(Boolean);
  return partes.join(', ');
}

/** Uma linha por canal informado, na ordem da tela ("Telefone: (11) 3333-4444"). */
export function linhasDosCanais(c: CanaisEmpresa): string[] {
  const rotulos: Record<(typeof REDES)[number], string> = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn' };
  const endereco = enderecoEmTexto(c.endereco);
  return [
    c.telefone && `Telefone: ${formatarTelefone(c.telefone)}`,
    c.whatsapp && `WhatsApp: ${formatarTelefone(c.whatsapp)}`,
    c.email && `E-mail: ${c.email}`,
    c.site && `Site: ${c.site}`,
    endereco && `Endereço: ${endereco}`,
    ...REDES.map((r) => c[r] && `${rotulos[r]}: ${c[r]}`),
    ...c.outras.map((o) => `${o.nome}: ${o.link}`),
  ].filter((l): l is string => Boolean(l));
}

export const resumoDosCanais = (c: CanaisEmpresa | null) => (canaisVazios(c) ? '' : linhasDosCanais(c!).join('; '));
