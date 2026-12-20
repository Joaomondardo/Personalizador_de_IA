// Canais de contato da empresa (Frente H, item 2): mascaras e comparacao da tela. Quem confere e normaliza e a API
// (compartilhado/domain/canais-empresa.ts); aqui so o que ajuda a digitar.
import type { CanaisEmpresa } from '../../_api/empresas';

export const MAXIMO_OUTRAS_REDES = 3;

/**
 * Perfil do Instagram (QA 19/12), a mesma regra da API: "@perfil", "perfil", "instagram.com/perfil" ou "https://www.instagram.com/perfil/"
 * viram "https://www.instagram.com/perfil". Usuário: letras, números, ponto e _, de 1 a 30. `''` se vazio; `null` se inválido.
 */
export function normalizarInstagram(valor: string): string | null {
  const v = valor.trim();
  if (!v) return '';
  const doLink = /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([^/?#\s]+)\/?(?:[?#].*)?$/i.exec(v);
  if (!doLink && /instagram\.com/i.test(v)) return null;
  const usuario = doLink ? doLink[1]! : v.replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(usuario) ? `https://www.instagram.com/${usuario}` : null;
}

export const canaisVaziosNaTela = (): CanaisEmpresa => ({
  telefone: '',
  whatsapp: '',
  email: '',
  site: '',
  endereco: { rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', cep: '' },
  instagram: '',
  facebook: '',
  tiktok: '',
  linkedin: '',
  outras: [],
});

/** Mascara de telefone brasileiro enquanto digita: "(11) 98888-7777" ou "(11) 3333-4444". Ate 11 digitos. */
export function mascaraTelefone(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Mascara do CEP: "01001-000". */
export function mascaraCep(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** Como os canais salvos aparecem nos campos: telefones e CEP com mascara; sem canais, tudo vazio. */
export function canaisParaTela(c: CanaisEmpresa | null): CanaisEmpresa {
  if (!c) return canaisVaziosNaTela();
  return { ...c, telefone: mascaraTelefone(c.telefone), whatsapp: mascaraTelefone(c.whatsapp), endereco: { ...c.endereco, cep: mascaraCep(c.endereco.cep) }, outras: c.outras.map((o) => ({ ...o })) };
}

/** Compara o que esta nos campos (espacos nas pontas nao contam; outra rede toda vazia nao conta). */
export function canaisIguaisNaTela(a: CanaisEmpresa | null, b: CanaisEmpresa | null): boolean {
  const canonico = (c: CanaisEmpresa | null) => {
    const x = c ?? canaisVaziosNaTela();
    const t = (v: string) => v.trim();
    return JSON.stringify([
      t(x.telefone), t(x.whatsapp), t(x.email), t(x.site),
      Object.values(x.endereco).map(t),
      [x.instagram, x.facebook, x.tiktok, x.linkedin].map(t),
      x.outras.map((o) => [t(o.nome), t(o.link)]).filter(([n, l]) => n || l),
    ]);
  };
  return canonico(a) === canonico(b);
}

const formatarTelefone = (d: string) => mascaraTelefone(d);

/** Linhas para a versao publicada ("Telefone: (11) 3333-4444"), as mesmas do agente. */
export function linhasDosCanais(c: CanaisEmpresa): string[] {
  const e = c.endereco;
  const ruaNumero = [e.rua, e.numero, e.complemento].filter(Boolean).join(', ');
  const endereco = [[ruaNumero, e.bairro].filter(Boolean).join(' - '), [e.cidade, e.uf].filter(Boolean).join('/'), e.cep ? `CEP ${mascaraCep(e.cep)}` : ''].filter(Boolean).join(', ');
  return [
    c.telefone && `Telefone: ${formatarTelefone(c.telefone)}`,
    c.whatsapp && `WhatsApp: ${formatarTelefone(c.whatsapp)}`,
    c.email && `E-mail: ${c.email}`,
    c.site && `Site: ${c.site}`,
    endereco && `Endereço: ${endereco}`,
    c.instagram && `Instagram: ${c.instagram}`,
    c.facebook && `Facebook: ${c.facebook}`,
    c.tiktok && `TikTok: ${c.tiktok}`,
    c.linkedin && `LinkedIn: ${c.linkedin}`,
    ...c.outras.map((o) => `${o.nome}: ${o.link}`),
  ].filter((l): l is string => Boolean(l));
}
