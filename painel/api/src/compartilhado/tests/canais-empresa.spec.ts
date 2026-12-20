// Frente H, item 2: canais de contato da empresa (regras puras). Todos opcionais, cada um no seu campo.
import { describe, expect, it } from 'vitest';
import {
  CANAIS_VAZIOS,
  canaisCanonico,
  canaisIguais,
  canaisVazios,
  conferirCanais,
  enderecoEmTexto,
  formatarTelefone,
  lerCanaisEmpresa,
  linhasDosCanais,
  MENSAGENS_CANAIS,
  normalizarLink,
  normalizarInstagram,
  normalizarTelefone,
} from '../domain/canais-empresa';

const completos = {
  telefone: '(11) 3333-4444',
  whatsapp: '+55 11 98888-7777',
  email: 'Contato@Empresa.com.br',
  site: 'www.empresa.com.br',
  endereco: { rua: 'Rua das Flores', numero: '123', complemento: 'sala 4', bairro: 'Centro', cidade: 'São Paulo', uf: 'sp', cep: '01001-000' },
  instagram: 'instagram.com/empresa',
  facebook: 'https://facebook.com/empresa',
  tiktok: '',
  linkedin: '',
  outras: [{ nome: 'YouTube', link: 'youtube.com/@empresa' }, { nome: '', link: '' }],
};

describe('canais da empresa: conferir e normalizar', () => {
  it('completos: telefone só com dígitos, e-mail em minúsculas, links com https, UF maiúscula, CEP só dígitos, outra rede vazia descartada', () => {
    const { canais, problemas } = conferirCanais(completos);
    expect(problemas).toEqual([]);
    expect(canais).toEqual({
      telefone: '1133334444',
      whatsapp: '11988887777',
      email: 'contato@empresa.com.br',
      site: 'https://www.empresa.com.br',
      endereco: { rua: 'Rua das Flores', numero: '123', complemento: 'sala 4', bairro: 'Centro', cidade: 'São Paulo', uf: 'SP', cep: '01001000' },
      instagram: 'https://www.instagram.com/empresa',
      facebook: 'https://facebook.com/empresa',
      tiktok: '',
      linkedin: '',
      outras: [{ nome: 'YouTube', link: 'https://youtube.com/@empresa' }],
    });
  });

  it('tudo opcional: vazio não tem problema nenhum', () => {
    expect(conferirCanais({})).toEqual({ canais: CANAIS_VAZIOS, problemas: [] });
    expect(canaisVazios(conferirCanais({}).canais)).toBe(true);
  });

  it('cada erro fica no próprio campo', () => {
    const { problemas } = conferirCanais({
      telefone: '3333-4444',
      whatsapp: '(01) 98888-7777',
      email: 'contato@empresa',
      site: 'javascript:alert(1)',
      instagram: 'não é link',
      endereco: { uf: 'XX', cep: '0100' },
      outras: [{ nome: 'Blog', link: '' }, { nome: '', link: 'blog.com' }],
    });
    expect(problemas).toEqual([
      { campo: 'canais.telefone', mensagem: MENSAGENS_CANAIS.telefone },
      { campo: 'canais.whatsapp', mensagem: MENSAGENS_CANAIS.telefone },
      { campo: 'canais.email', mensagem: MENSAGENS_CANAIS.email },
      { campo: 'canais.site', mensagem: MENSAGENS_CANAIS.link },
      { campo: 'canais.instagram', mensagem: MENSAGENS_CANAIS.instagram },
      { campo: 'canais.endereco.uf', mensagem: MENSAGENS_CANAIS.uf },
      { campo: 'canais.endereco.cep', mensagem: MENSAGENS_CANAIS.cep },
      { campo: 'canais.outras.0.link', mensagem: MENSAGENS_CANAIS.outraIncompleta },
      { campo: 'canais.outras.1.nome', mensagem: MENSAGENS_CANAIS.outraIncompleta },
    ]);
  });

  it('no máximo 3 outras redes; textos longos demais são recusados', () => {
    const quatro = Array.from({ length: 4 }, (_, i) => ({ nome: `Rede ${i}`, link: `rede${i}.com` }));
    expect(conferirCanais({ outras: quatro }).problemas).toEqual([{ campo: 'canais.outras', mensagem: MENSAGENS_CANAIS.muitasOutras }]);
    expect(conferirCanais({ endereco: { rua: 'x'.repeat(121) } }).problemas).toEqual([{ campo: 'canais.endereco.rua', mensagem: MENSAGENS_CANAIS.longo(120) }]);
  });

  it('telefone: DDD + 8 ou 9 dígitos; +55 sai; DDD começando por 0 não vale', () => {
    expect(normalizarTelefone('11 98888-7777')).toBe('11988887777');
    expect(normalizarTelefone('+55 (21) 2222-3333')).toBe('2122223333');
    expect(normalizarTelefone('')).toBe('');
    for (const ruim of ['98888-7777', '011988887777', '(11) 0888-7777', '123']) expect(normalizarTelefone(ruim), ruim).toBeNull();
    expect(formatarTelefone('11988887777')).toBe('(11) 98888-7777');
    expect(formatarTelefone('1133334444')).toBe('(11) 3333-4444');
  });

  it('links: só http e https, com domínio', () => {
    expect(normalizarLink('empresa.com.br')).toBe('https://empresa.com.br');
    expect(normalizarLink('http://empresa.com/contato?x=1')).toBe('http://empresa.com/contato?x=1');
    for (const ruim of ['ftp://empresa.com', 'javascript:alert(1)', 'localhost', 'empresa com']) expect(normalizarLink(ruim), ruim).toBeNull();
  });
});

describe('Instagram (QA 19/12)', () => {
  it.each(['@boaobra', 'boaobra', 'instagram.com/boaobra', 'https://www.instagram.com/boaobra/', 'http://instagram.com/boaobra', 'www.instagram.com/boaobra?igsh=abc', '  @boaobra  '])('aceita %j e guarda https://www.instagram.com/boaobra', (entrada) => {
    expect(normalizarInstagram(entrada)).toBe('https://www.instagram.com/boaobra');
  });
  it('aceita letras, números, ponto e _, até 30 caracteres', () => {
    expect(normalizarInstagram('@boa.obra_2026')).toBe('https://www.instagram.com/boa.obra_2026');
    expect(normalizarInstagram('a'.repeat(30))).toBe(`https://www.instagram.com/${'a'.repeat(30)}`);
    expect(normalizarInstagram('a'.repeat(31))).toBeNull();
  });
  it.each(['boa obra', '@boa-obra', '@@boaobra', 'instagram.com/', 'instagram.com/a/b', 'https://facebook.com/boaobra', 'boa$obra', 'instagram.com/boa obra'])('recusa %j', (entrada) => {
    expect(normalizarInstagram(entrada)).toBeNull();
  });
  it('vazio vale vazio; erro próprio no campo canais.instagram; o que já estava guardado continua legível', () => {
    expect(normalizarInstagram('  ')).toBe('');
    expect(conferirCanais({ instagram: 'boa obra' }).problemas).toEqual([{ campo: 'canais.instagram', mensagem: 'Confira o perfil. Ex.: @boaobra ou instagram.com/boaobra' }]);
    expect(conferirCanais({ instagram: '@boaobra' }).canais.instagram).toBe('https://www.instagram.com/boaobra');
    expect(lerCanaisEmpresa({ instagram: 'https://instagram.com/a/b', site: 'empresa.com.br' })?.instagram).toBe('https://instagram.com/a/b');
  });
});

describe('canais da empresa: leitura, comparação e texto', () => {
  const { canais } = conferirCanais(completos);

  it('lê o JSON guardado; inválido ou vazio vira null', () => {
    expect(lerCanaisEmpresa(JSON.parse(JSON.stringify(canais)))).toEqual(canais);
    for (const ruim of [null, 'texto', [], { telefone: '123' }, CANAIS_VAZIOS]) expect(lerCanaisEmpresa(ruim)).toBeNull();
  });

  it('null e tudo vazio são iguais; mudar um canal muda a comparação', () => {
    expect(canaisIguais(null, CANAIS_VAZIOS)).toBe(true);
    expect(canaisCanonico(null)).toBe('');
    expect(canaisIguais(canais, { ...canais, email: 'outro@empresa.com.br' })).toBe(false);
  });

  it('uma linha por canal informado, na ordem da tela', () => {
    expect(linhasDosCanais(canais)).toEqual([
      'Telefone: (11) 3333-4444',
      'WhatsApp: (11) 98888-7777',
      'E-mail: contato@empresa.com.br',
      'Site: https://www.empresa.com.br',
      'Endereço: Rua das Flores, 123, sala 4 - Centro, São Paulo/SP, CEP 01001-000',
      'Instagram: https://www.instagram.com/empresa',
      'Facebook: https://facebook.com/empresa',
      'YouTube: https://youtube.com/@empresa',
    ]);
    expect(enderecoEmTexto({ ...canais.endereco, rua: '', numero: '', complemento: '', bairro: '' })).toBe('São Paulo/SP, CEP 01001-000');
  });
});
