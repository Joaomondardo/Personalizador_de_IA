import { describe, expect, it, vi } from 'vitest';
import { ErroProcessamento } from '../domain/erros-item';
import { enderecoBloqueado, escolherEndereco, UrlBloqueada, validarUrl } from '../domain/guarda-ssrf';
import { BuscadorLinkSeguro, type RespostaTransporte, type Resolvedor, type Transporte } from '../infrastructure/adapters/buscador-link.seguro';

describe('guarda SSRF: endereços IP', () => {
  it.each([
    '127.0.0.1', '127.255.255.254', '10.0.0.1', '10.255.255.255', '172.16.0.1', '172.31.255.255', '192.168.0.1', '192.168.255.255',
    '169.254.169.254', '169.254.0.1', '0.0.0.0', '100.64.0.1', '224.0.0.1', '255.255.255.255',
    '::1', '::', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:169.254.169.254',
    '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::1',
    // SEC-06: IPv4 embutido em outras formas e faixas fora de 2000::/3
    '::7f00:1', '::127.0.0.1', '::ffff:0:127.0.0.1', '::ffff:0:7f00:1', '64:ff9b:1::7f00:1', '64:ff9b:1::a00:1', '::ffff:8.8.8.8', '::808:808',
    '2001:0:4136:e378:8000:63bf:3fff:fdd2', '2001:10::1', '2001:20::1', '2001:db8::1', '2002:808:808::1', '3fff::1', '192.88.99.1', '0:0:0:0:0:ffff:7f00:1', '[::1]',
  ])('bloqueia %s', (ip) => {
    expect(enderecoBloqueado(ip)).toBe(true);
  });

  it.each(['8.8.8.8', '1.1.1.1', '93.184.216.34', '172.15.255.255', '172.32.0.1', '11.0.0.1', '192.167.1.1', '169.253.1.1', '2606:4700:4700::1111', '2001:4860:4860::8888', '2a00:1450:4001:81b::200e'])(
    'libera o público %s',
    (ip) => {
      expect(enderecoBloqueado(ip)).toBe(false);
    },
  );

  it('texto que não é IP é tratado como bloqueado', () => {
    expect(enderecoBloqueado('nao-e-ip')).toBe(true);
  });
});

describe('guarda SSRF: URL', () => {
  it.each([
    'http://localhost/x', 'http://LOCALHOST:8080/', 'http://localhost./x', 'http://app.localhost/', 'http://127.0.0.1/', 'http://127.1/',
    'http://0x7f.0.0.1/', 'http://2130706433/', 'http://017700000001/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://10.1.2.3/',
    'http://192.168.1.1/admin', 'http://169.254.169.254/latest/meta-data/', 'http://metadata.google.internal/', 'http://servidor/', 'http://impressora.local/',
    'ftp://exemplo.com/arquivo', 'file:///etc/passwd', 'javascript:alert(1)', 'data:text/plain,oi', 'gopher://exemplo.com', 'http://usuario:senha@exemplo.com/',
    'não é uma url', '', 'http://',
  ])('recusa %j', (entrada) => {
    expect(() => validarUrl(entrada)).toThrow(UrlBloqueada);
  });

  it.each(['http://exemplo.com.br/pagina', 'https://exemplo.com/a?b=c#d', 'https://8.8.8.8/', 'https://sub.dominio.com.br:8443/x'])('aceita %s', (entrada) => {
    expect(validarUrl(entrada).href).toMatch(/^https?:/);
  });

  it('escolher endereço recusa o nome se QUALQUER resposta do DNS for interna', () => {
    expect(() =>
      escolherEndereco('exemplo.com', [
        { address: '93.184.216.34', family: 4 },
        { address: '10.0.0.5', family: 4 },
      ]),
    ).toThrow(UrlBloqueada);
    expect(escolherEndereco('exemplo.com', [{ address: '93.184.216.34', family: 4 }])).toEqual({ address: '93.184.216.34', family: 4 });
    expect(() => escolherEndereco('exemplo.com', [])).toThrow(UrlBloqueada);
  });
});

const ambiente = { LINK_FETCH_TIMEOUT_MS: 5000, LINK_FETCH_MAX_BYTES: 1_000_000 };
const html = (corpo: string): RespostaTransporte => ({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, corpo: Buffer.from(corpo) });
const redirecionar = (para: string, status = 302): RespostaTransporte => ({ status, headers: { location: para }, corpo: Buffer.alloc(0) });
const publico: Resolvedor = async () => [{ address: '93.184.216.34', family: 4 }];

describe('buscador de link seguro (resolver e transporte simulados)', () => {
  it('conecta no IP já validado e devolve o corpo', async () => {
    const transporte = vi.fn<Transporte>(async () => html('<p>Olá</p>'));
    const pagina = await new BuscadorLinkSeguro(ambiente, publico, transporte).buscar('https://exemplo.com/a');
    expect(pagina).toMatchObject({ tipoConteudo: 'text/html', corpo: '<p>Olá</p>', urlFinal: 'https://exemplo.com/a' });
    expect(transporte.mock.calls[0]![0].endereco).toEqual({ address: '93.184.216.34', family: 4 });
  });

  it('DNS rebinding: usa o IP da resolução validada e não resolve de novo', async () => {
    let chamadas = 0;
    const resolver: Resolvedor = async () => (++chamadas === 1 ? [{ address: '93.184.216.34', family: 4 }] : [{ address: '127.0.0.1', family: 4 }]);
    const transporte = vi.fn<Transporte>(async () => html('ok'));
    await new BuscadorLinkSeguro(ambiente, resolver, transporte).buscar('https://exemplo.com/');
    expect(chamadas).toBe(1);
    expect(transporte.mock.calls[0]![0].endereco.address).toBe('93.184.216.34');
  });

  it.each(['http://127.0.0.1/', 'http://localhost/', 'http://169.254.169.254/latest/meta-data/', 'ftp://exemplo.com/a'])('recusa %s sem abrir conexão', async (url) => {
    const transporte = vi.fn<Transporte>(async () => html('x'));
    await expect(new BuscadorLinkSeguro(ambiente, publico, transporte).buscar(url)).rejects.toBeInstanceOf(UrlBloqueada);
    expect(transporte).not.toHaveBeenCalled();
  });

  it('recusa nome cujo DNS aponta para rede privada', async () => {
    const privado: Resolvedor = async () => [{ address: '192.168.0.10', family: 4 }];
    const transporte = vi.fn<Transporte>(async () => html('x'));
    await expect(new BuscadorLinkSeguro(ambiente, privado, transporte).buscar('https://interno.exemplo.com/')).rejects.toBeInstanceOf(UrlBloqueada);
    expect(transporte).not.toHaveBeenCalled();
  });

  it('redirect para IP privado, localhost ou metadados é recusado no salto', async () => {
    for (const destino of ['http://127.0.0.1/segredo', 'http://169.254.169.254/latest/meta-data/', 'http://localhost:8080/', 'file:///etc/passwd']) {
      const transporte = vi.fn<Transporte>(async () => redirecionar(destino));
      await expect(new BuscadorLinkSeguro(ambiente, publico, transporte).buscar('https://exemplo.com/')).rejects.toBeInstanceOf(UrlBloqueada);
      expect(transporte).toHaveBeenCalledTimes(1); // só o primeiro salto foi pedido
    }
  });

  it('redirect para nome que resolve para rede privada é recusado (revalida o DNS em cada salto)', async () => {
    const resolver: Resolvedor = async (host) => (host === 'exemplo.com' ? [{ address: '93.184.216.34', family: 4 }] : [{ address: '10.0.0.9', family: 4 }]);
    const transporte = vi.fn<Transporte>(async () => redirecionar('https://rede-interna.exemplo.com/'));
    await expect(new BuscadorLinkSeguro(ambiente, resolver, transporte).buscar('https://exemplo.com/')).rejects.toBeInstanceOf(UrlBloqueada);
    expect(transporte).toHaveBeenCalledTimes(1);
  });

  it('segue até 3 redirects, resolvendo caminho relativo, e recusa o quarto', async () => {
    const respostas = [redirecionar('/b'), redirecionar('https://outro.com/c', 301), redirecionar('/d', 307), html('chegou')];
    const transporte = vi.fn<Transporte>(async () => respostas.shift()!);
    const pagina = await new BuscadorLinkSeguro(ambiente, publico, transporte).buscar('https://exemplo.com/a');
    expect(pagina.urlFinal).toBe('https://outro.com/d');
    expect(transporte).toHaveBeenCalledTimes(4);

    const sempre = vi.fn<Transporte>(async () => redirecionar('/mais'));
    const erro = await new BuscadorLinkSeguro(ambiente, publico, sempre).buscar('https://exemplo.com/').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroProcessamento);
    expect((erro as ErroProcessamento).message).toMatch(/redireciona vezes demais/);
    expect((erro as ErroProcessamento).transitorio).toBe(false);
    expect(sempre).toHaveBeenCalledTimes(4);
  });

  it('só aceita text/html e text/plain', async () => {
    const tipos: Array<[string, boolean]> = [['text/plain', true], ['text/html; charset=iso-8859-1', true], ['application/pdf', false], ['image/png', false], ['application/json', false], ['', false]];
    for (const [tipo, ok] of tipos) {
      const transporte: Transporte = async () => ({ status: 200, headers: tipo ? { 'content-type': tipo } : {}, corpo: Buffer.from('oi') });
      const resultado = new BuscadorLinkSeguro(ambiente, publico, transporte).buscar('https://exemplo.com/');
      if (ok) await expect(resultado).resolves.toMatchObject({ corpo: 'oi' });
      else await expect(resultado).rejects.toBeInstanceOf(ErroProcessamento);
    }
  });

  it('decodifica o charset informado', async () => {
    const transporte: Transporte = async () => ({ status: 200, headers: { 'content-type': 'text/html; charset=iso-8859-1' }, corpo: Buffer.from('ação', 'latin1') });
    expect((await new BuscadorLinkSeguro(ambiente, publico, transporte).buscar('https://exemplo.com/')).corpo).toBe('ação');
  });

  it('classifica status: 404 definitivo, 503 e 429 transitórios', async () => {
    const com = (status: number): Transporte => async () => ({ status, headers: {}, corpo: Buffer.alloc(0) });
    const erroDe = (status: number) => new BuscadorLinkSeguro(ambiente, publico, com(status)).buscar('https://exemplo.com/').catch((e: ErroProcessamento) => e) as Promise<ErroProcessamento>;
    expect(((await erroDe(404)) as ErroProcessamento).transitorio).toBe(false);
    expect(((await erroDe(403)) as ErroProcessamento).transitorio).toBe(false);
    expect(((await erroDe(503)) as ErroProcessamento).transitorio).toBe(true);
    expect(((await erroDe(429)) as ErroProcessamento).transitorio).toBe(true);
  });
});
