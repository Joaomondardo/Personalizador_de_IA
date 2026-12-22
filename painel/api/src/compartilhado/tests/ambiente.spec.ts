import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { aceitaPessoasFicticias, carregarAmbiente, ehLoopback, painelEmHttps } from '../infrastructure/ambiente';

const valido = () => ({
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://painel_app:x@127.0.0.1:5452/personalizador',
  SESSAO_SEGREDO: 's'.repeat(40),
  CHAVE_CREDENCIAIS: randomBytes(32).toString('base64'),
  MOTOR_URL: 'http://127.0.0.1:8100',
  MOTOR_TOKEN_SERVICO: 'm'.repeat(40),
  GATEWAY_TOKEN_SERVICO: 'g'.repeat(40),
  UPPCHANNEL_SEGREDO_ENTRADA: 'u'.repeat(40),
  SEGREDO_ENTRADA_ADMIN: 'a'.repeat(40),
  WEB_URL: 'http://localhost:3100',
});

describe('ambiente (fail-fast)', () => {
  it('aceita o conjunto mínimo e aplica padrões só ao que não é segredo', () => {
    const a = carregarAmbiente(valido());
    expect(a.API_PORTA).toBe(3101);
    expect(a.WORKER_ATIVO).toBe(true);
    expect(a.MODO_DEMONSTRACAO).toBe(false);
    expect(a.JOBS_INTERVALO_MS).toBe(1000);
  });

  it.each(['SESSAO_SEGREDO', 'UPPCHANNEL_SEGREDO_ENTRADA', 'SEGREDO_ENTRADA_ADMIN', 'CHAVE_CREDENCIAIS', 'MOTOR_TOKEN_SERVICO', 'GATEWAY_TOKEN_SERVICO', 'DATABASE_URL'])(
    'não sobe sem %s',
    (variavel) => {
      const env: Record<string, string | undefined> = valido();
      delete env[variavel];
      expect(() => carregarAmbiente(env as NodeJS.ProcessEnv)).toThrow(new RegExp(variavel));
    },
  );

  it('SEC-001: NODE_ENV é obrigatório e explícito (sem padrão) e só aceita os três valores', () => {
    const env: Record<string, string | undefined> = valido();
    delete env.NODE_ENV;
    expect(() => carregarAmbiente(env as NodeJS.ProcessEnv)).toThrow(/NODE_ENV/);
    expect(() => carregarAmbiente({ ...valido(), NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
    expect(() => carregarAmbiente({ ...valido(), NODE_ENV: '' })).toThrow(/NODE_ENV/);
    for (const v of ['development', 'test', 'production']) expect(carregarAmbiente({ ...valido(), NODE_ENV: v }).NODE_ENV).toBe(v);
  });

  it('SEC-001: modo demonstração só em máquina local (WEB_URL e DATABASE_URL em loopback, fora de produção)', () => {
    const demo = { ...valido(), MODO_DEMONSTRACAO: 'true' };
    expect(carregarAmbiente(demo).MODO_DEMONSTRACAO).toBe(true);
    expect(carregarAmbiente({ ...demo, WEB_URL: 'http://127.0.0.1:3100', DATABASE_URL: 'postgresql://x:y@[::1]:5452/db' }).MODO_DEMONSTRACAO).toBe(true);
    expect(() => carregarAmbiente({ ...demo, NODE_ENV: 'production' })).toThrow(/MODO_DEMONSTRACAO/);
    expect(() => carregarAmbiente({ ...demo, WEB_URL: 'https://painel.exemplo.com.br' })).toThrow(/WEB_URL/);
    expect(() => carregarAmbiente({ ...demo, DATABASE_URL: 'postgresql://painel_app:x@db.exemplo.com.br:5432/personalizador' })).toThrow(/DATABASE_URL/);
    // Um host que apenas começa com "localhost" não é loopback.
    expect(() => carregarAmbiente({ ...demo, WEB_URL: 'http://localhost.evil.test:3100' })).toThrow(/WEB_URL/);
    expect(() => carregarAmbiente({ ...demo, WEB_URL: 'https://painel.exemplo.com.br/localhost' })).toThrow(/WEB_URL/);
    // Sem demonstração, endereços remotos são normais.
    expect(carregarAmbiente({ ...valido(), NODE_ENV: 'production', WEB_URL: 'https://painel.exemplo.com.br', DATABASE_URL: 'postgresql://painel_app:x@db.exemplo.com.br:5432/personalizador' }).MODO_DEMONSTRACAO).toBe(false);
  });

  it('ehLoopback e painelEmHttps', () => {
    expect(['http://localhost:3100', 'http://127.0.0.1', 'http://[::1]:3100', 'postgresql://u:p@localhost:5452/d'].map(ehLoopback)).toEqual([true, true, true, true]);
    expect(['http://localhost.evil.test', 'http://10.0.0.1', 'https://exemplo.com', 'nao-e-url', ''].map(ehLoopback)).toEqual([false, false, false, false, false]);
    expect(painelEmHttps({ WEB_URL: 'https://painel.exemplo.com.br' })).toBe(true);
    expect(painelEmHttps({ WEB_URL: 'http://localhost:3100' })).toBe(false);
  });

  it('SEC-006: o segredo anterior não pode ser igual ao atual', () => {
    const s = 'u'.repeat(40);
    expect(() => carregarAmbiente({ ...valido(), UPPCHANNEL_SEGREDO_ENTRADA: s, UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR: s })).toThrow(/UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR/);
    expect(carregarAmbiente({ ...valido(), UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR: 'v'.repeat(40) }).UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR).toBe('v'.repeat(40));
  });

  it('"false" é falso (sem coerção de string)', () => {
    expect(carregarAmbiente({ ...valido(), WORKER_ATIVO: 'false', MODO_DEMONSTRACAO: 'false' }).WORKER_ATIVO).toBe(false);
  });

  it('recusa chave de tamanho errado, segredo curto e demonstração em produção', () => {
    expect(() => carregarAmbiente({ ...valido(), CHAVE_CREDENCIAIS: Buffer.from('curta').toString('base64') })).toThrow(/CHAVE_CREDENCIAIS/);
    expect(() => carregarAmbiente({ ...valido(), SESSAO_SEGREDO: 'curto' })).toThrow(/SESSAO_SEGREDO/);
    expect(() => carregarAmbiente({ ...valido(), NODE_ENV: 'production', MODO_DEMONSTRACAO: 'true' })).toThrow(/MODO_DEMONSTRACAO/);
  });

  it('SEC-10: UPPCHANNEL_API_URL precisa ser https em produção; fora dela http é aceito', () => {
    const producao = { ...valido(), NODE_ENV: 'production' };
    expect(() => carregarAmbiente({ ...producao, UPPCHANNEL_API_URL: 'http://api.wts.chat' })).toThrow(/UPPCHANNEL_API_URL/);
    expect(carregarAmbiente({ ...producao, UPPCHANNEL_API_URL: 'https://api.wts.chat' }).UPPCHANNEL_API_URL).toBe('https://api.wts.chat');
    expect(carregarAmbiente(producao).UPPCHANNEL_API_URL.startsWith('https://')).toBe(true);
    expect(carregarAmbiente({ ...valido(), UPPCHANNEL_API_URL: 'http://127.0.0.1:9999' }).UPPCHANNEL_API_URL).toBe('http://127.0.0.1:9999');
  });

  it('UPPCHANNEL_API_URL e UPPCHANNEL_RPS: vazio vale como ausente (padrão); os nomes antigos HELENA_* não são mais lidos', () => {
    const base = valido();
    // docker-compose repassa a variável vazia quando ela não está no .env: vale o padrão
    expect(carregarAmbiente({ ...base, UPPCHANNEL_API_URL: '' }).UPPCHANNEL_API_URL).toBe('https://api.wts.chat');
    expect(carregarAmbiente(base).UPPCHANNEL_API_URL).toBe('https://api.wts.chat');
    expect(carregarAmbiente({ ...base, UPPCHANNEL_API_URL: 'https://novo.exemplo.test' }).UPPCHANNEL_API_URL).toBe('https://novo.exemplo.test');
    expect(carregarAmbiente({ ...base, UPPCHANNEL_RPS: '' }).UPPCHANNEL_RPS).toBe(5);
    expect(carregarAmbiente({ ...base, UPPCHANNEL_RPS: '3' }).UPPCHANNEL_RPS).toBe(3);
    expect(carregarAmbiente({ ...base, HELENA_API_URL: 'https://antigo.exemplo.test', HELENA_RPS: '7' })).toMatchObject({ UPPCHANNEL_API_URL: 'https://api.wts.chat', UPPCHANNEL_RPS: 5 });
  });

  it('não vaza o valor do segredo na mensagem de erro', () => {
    try {
      carregarAmbiente({ ...valido(), SESSAO_SEGREDO: 'segredo-curto-demais' });
    } catch (e) {
      expect(String((e as Error).message)).not.toContain('segredo-curto-demais');
    }
  });

  it('UPPCHANNEL_SEGREDO_ENTRADA: obrigatório, mínimo 32 caracteres, sem valor padrão; o anterior é opcional', () => {
    const base = valido();
    const semSegredo: Record<string, string | undefined> = { ...base };
    delete semSegredo.UPPCHANNEL_SEGREDO_ENTRADA;
    expect(() => carregarAmbiente(semSegredo as NodeJS.ProcessEnv)).toThrow(/UPPCHANNEL_SEGREDO_ENTRADA/);
    expect(() => carregarAmbiente({ ...base, UPPCHANNEL_SEGREDO_ENTRADA: 'curto' })).toThrow(/UPPCHANNEL_SEGREDO_ENTRADA/);
    expect(carregarAmbiente(base).UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR).toBeUndefined();
    expect(() => carregarAmbiente({ ...base, UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR: 'curto' })).toThrow(/UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR/);
  });

  it('EQUIPES_FONTE: padrão local; aceita uppchannel; recusa outro valor', () => {
    expect(carregarAmbiente(valido()).EQUIPES_FONTE).toBe('local');
    expect(carregarAmbiente({ ...valido(), EQUIPES_FONTE: 'uppchannel' }).EQUIPES_FONTE).toBe('uppchannel');
    expect(() => carregarAmbiente({ ...valido(), EQUIPES_FONTE: 'outra' })).toThrow(/EQUIPES_FONTE/);
  });

  it('PROXIES_CONFIAVEIS: padrão 1; aceita 0 (não confia em proxy); recusa negativo e não numérico', () => {
    expect(carregarAmbiente(valido()).PROXIES_CONFIAVEIS).toBe(1);
    expect(carregarAmbiente({ ...valido(), PROXIES_CONFIAVEIS: '0' }).PROXIES_CONFIAVEIS).toBe(0);
    expect(carregarAmbiente({ ...valido(), PROXIES_CONFIAVEIS: '2' }).PROXIES_CONFIAVEIS).toBe(2);
    expect(() => carregarAmbiente({ ...valido(), PROXIES_CONFIAVEIS: '-1' })).toThrow(/PROXIES_CONFIAVEIS/);
    expect(() => carregarAmbiente({ ...valido(), PROXIES_CONFIAVEIS: 'muitos' })).toThrow(/PROXIES_CONFIAVEIS/);
  });

});

describe('entrada sem assinatura (item 98): desligada por padrão; em produção exige o aceite', () => {
  const producao = () => ({ ...valido(), NODE_ENV: 'production', WEB_URL: 'https://painel.exemplo.com.br', DATABASE_URL: 'postgresql://painel_app:x@banco:5432/personalizador' });

  it('padrão desligado; vazio vale como ausente (o Compose repassa texto vazio); só aceita true ou false', () => {
    expect(carregarAmbiente(valido()).ENTRADA_SEM_ASSINATURA).toBe(false);
    expect(carregarAmbiente({ ...valido(), ENTRADA_SEM_ASSINATURA: '', ENTRADA_SEM_ASSINATURA_ACEITO: '' }).ENTRADA_SEM_ASSINATURA).toBe(false);
    expect(carregarAmbiente({ ...valido(), ENTRADA_SEM_ASSINATURA: 'false', ENTRADA_SEM_ASSINATURA_ACEITO: 'sim' }).ENTRADA_SEM_ASSINATURA).toBe(false);
    for (const v of ['sim', '1', 'TRUE', 'True']) expect(() => carregarAmbiente({ ...valido(), ENTRADA_SEM_ASSINATURA: v })).toThrow(/ENTRADA_SEM_ASSINATURA/);
  });

  it('fora de produção liga sem o aceite', () => {
    expect(carregarAmbiente({ ...valido(), ENTRADA_SEM_ASSINATURA: 'true' }).ENTRADA_SEM_ASSINATURA).toBe(true);
    expect(carregarAmbiente({ ...valido(), NODE_ENV: 'test', ENTRADA_SEM_ASSINATURA: 'true' }).ENTRADA_SEM_ASSINATURA).toBe(true);
  });

  it('em produção, true sem ENTRADA_SEM_ASSINATURA_ACEITO=sim impede a subida', () => {
    expect(carregarAmbiente(producao()).ENTRADA_SEM_ASSINATURA).toBe(false);
    for (const aceito of [undefined, '', 'nao', 'true', 'SIM', ' sim']) {
      const env: Record<string, string | undefined> = { ...producao(), ENTRADA_SEM_ASSINATURA: 'true', ENTRADA_SEM_ASSINATURA_ACEITO: aceito };
      if (aceito === undefined) delete env.ENTRADA_SEM_ASSINATURA_ACEITO;
      expect(() => carregarAmbiente(env as NodeJS.ProcessEnv), `aceito=${String(aceito)}`).toThrow(/ENTRADA_SEM_ASSINATURA: .*ENTRADA_SEM_ASSINATURA_ACEITO=sim/);
    }
    expect(carregarAmbiente({ ...producao(), ENTRADA_SEM_ASSINATURA: 'true', ENTRADA_SEM_ASSINATURA_ACEITO: 'sim' }).ENTRADA_SEM_ASSINATURA).toBe(true);
    // O aceite sozinho não liga nada.
    expect(carregarAmbiente({ ...producao(), ENTRADA_SEM_ASSINATURA_ACEITO: 'sim' }).ENTRADA_SEM_ASSINATURA).toBe(false);
  });
});

describe('P9 (U10): segredo de administrador e pessoas fictícias', () => {
  const prod = { ...valido(), NODE_ENV: 'production', WEB_URL: 'https://painel.exemplo.com.br', DATABASE_URL: 'postgresql://painel_app:x@db.exemplo.com.br:5432/personalizador' };

  it('SEGREDO_ENTRADA_ADMIN: curto demais ou igual ao do Uppchannel (atual ou anterior) impede a subida, sem mostrar o valor', () => {
    expect(() => carregarAmbiente({ ...valido(), SEGREDO_ENTRADA_ADMIN: 'curto' })).toThrow(/SEGREDO_ENTRADA_ADMIN/);
    expect(() => carregarAmbiente({ ...valido(), SEGREDO_ENTRADA_ADMIN: 'u'.repeat(40) })).toThrow(/SEGREDO_ENTRADA_ADMIN/);
    expect(() => carregarAmbiente({ ...valido(), UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR: 'v'.repeat(40), SEGREDO_ENTRADA_ADMIN: 'v'.repeat(40) })).toThrow(/SEGREDO_ENTRADA_ADMIN/);
    try {
      carregarAmbiente({ ...valido(), SEGREDO_ENTRADA_ADMIN: 'u'.repeat(40) });
    } catch (e) {
      expect(String((e as Error).message)).not.toContain('u'.repeat(40));
    }
  });

  it('SEGREDO_ENTRADA_ADMIN_ANTERIOR: opcional; igual ao atual ou ao do Uppchannel (atual ou anterior) é recusado (SEC-O7)', () => {
    expect(carregarAmbiente({ ...valido(), SEGREDO_ENTRADA_ADMIN_ANTERIOR: 'b'.repeat(40) }).SEGREDO_ENTRADA_ADMIN_ANTERIOR).toBe('b'.repeat(40));
    expect(carregarAmbiente({ ...valido(), SEGREDO_ENTRADA_ADMIN_ANTERIOR: '' }).SEGREDO_ENTRADA_ADMIN_ANTERIOR).toBeUndefined();
    expect(() => carregarAmbiente({ ...valido(), SEGREDO_ENTRADA_ADMIN_ANTERIOR: 'a'.repeat(40) })).toThrow(/SEGREDO_ENTRADA_ADMIN_ANTERIOR/);
    expect(() => carregarAmbiente({ ...valido(), SEGREDO_ENTRADA_ADMIN_ANTERIOR: 'u'.repeat(40) })).toThrow(/SEGREDO_ENTRADA_ADMIN_ANTERIOR/);
    expect(() => carregarAmbiente({ ...valido(), UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR: 'v'.repeat(40), SEGREDO_ENTRADA_ADMIN_ANTERIOR: 'v'.repeat(40) })).toThrow(/SEGREDO_ENTRADA_ADMIN_ANTERIOR/);
    expect(() => carregarAmbiente({ ...valido(), SEGREDO_ENTRADA_ADMIN_ANTERIOR: 'curto' })).toThrow(/SEGREDO_ENTRADA_ADMIN_ANTERIOR/);
  });

  it('MODO_DEMONSTRACAO em produção continua recusado', () => {
    expect(() => carregarAmbiente({ ...valido(), NODE_ENV: 'production', MODO_DEMONSTRACAO: 'true' })).toThrow(/MODO_DEMONSTRACAO/);
  });

  it('aceitaPessoasFicticias: só development/test com WEB_URL e DATABASE_URL em loopback (U1)', () => {
    const base = { NODE_ENV: 'development' as const, WEB_URL: 'http://localhost:3100', DATABASE_URL: 'postgresql://u:p@127.0.0.1:5452/d' };
    expect(aceitaPessoasFicticias(base)).toBe(true);
    expect(aceitaPessoasFicticias({ ...base, NODE_ENV: 'test' })).toBe(true);
    expect(aceitaPessoasFicticias({ ...base, NODE_ENV: 'production' })).toBe(false);
    expect(aceitaPessoasFicticias({ ...base, WEB_URL: 'https://painel.exemplo.com.br' })).toBe(false);
    expect(aceitaPessoasFicticias({ ...base, DATABASE_URL: 'postgresql://u:p@banco:5432/d' })).toBe(false);
    expect(aceitaPessoasFicticias({ ...base, DATABASE_URL: 'postgresql://u:p@127.0.0.2:5452/d' })).toBe(false);
    expect(aceitaPessoasFicticias({ ...base, WEB_URL: 'http://localhost.evil.com' })).toBe(false);
  });
});

describe('ambiente: checagem de conflito ao publicar (DEV-364; casos 14 e 15; decisão do João, 21/12)', () => {
  it('CHECAGEM_CONFLITO_ATIVA ausente: desligada fora da demonstração, ligada em demonstração; valor explícito vence nos dois sentidos', () => {
    expect(carregarAmbiente(valido()).CHECAGEM_CONFLITO_ATIVA).toBe(false);
    expect(carregarAmbiente({ ...valido(), MODO_DEMONSTRACAO: 'true' }).CHECAGEM_CONFLITO_ATIVA).toBe(true);
    expect(carregarAmbiente({ ...valido(), CHECAGEM_CONFLITO_ATIVA: 'true' }).CHECAGEM_CONFLITO_ATIVA).toBe(true);
    expect(carregarAmbiente({ ...valido(), MODO_DEMONSTRACAO: 'true', CHECAGEM_CONFLITO_ATIVA: 'false' }).CHECAGEM_CONFLITO_ATIVA).toBe(false);
  });

  it('CHECAGEM_CONFLITO_ATIVA vazia vale ausente (o Compose repassa vazio); texto fora de true e false é recusado', () => {
    expect(carregarAmbiente({ ...valido(), CHECAGEM_CONFLITO_ATIVA: '' }).CHECAGEM_CONFLITO_ATIVA).toBe(false);
    expect(() => carregarAmbiente({ ...valido(), CHECAGEM_CONFLITO_ATIVA: 'sim' })).toThrow(/CHECAGEM_CONFLITO_ATIVA/);
  });

  it('modelo padrão gpt-6-luna e troca por variável', () => {
    expect(carregarAmbiente(valido()).CHECAGEM_CONFLITO_MODELO).toBe('gpt-6-luna');
    expect(carregarAmbiente({ ...valido(), CHECAGEM_CONFLITO_MODELO: 'outro' }).CHECAGEM_CONFLITO_MODELO).toBe('outro');
  });

  it('prazo: padrão 15 000 ms; acima do teto (60 000) e abaixo do mínimo (999) recusam a subida (caso 14)', () => {
    expect(carregarAmbiente(valido()).CHECAGEM_CONFLITO_TIMEOUT_MS).toBe(15_000);
    expect(carregarAmbiente({ ...valido(), CHECAGEM_CONFLITO_TIMEOUT_MS: '1000' }).CHECAGEM_CONFLITO_TIMEOUT_MS).toBe(1000);
    expect(() => carregarAmbiente({ ...valido(), CHECAGEM_CONFLITO_TIMEOUT_MS: '60000' })).toThrow(/CHECAGEM_CONFLITO_TIMEOUT_MS/);
    expect(() => carregarAmbiente({ ...valido(), CHECAGEM_CONFLITO_TIMEOUT_MS: '999' })).toThrow(/CHECAGEM_CONFLITO_TIMEOUT_MS/);
  });
});

describe('ambiente: coleta dos números do atendimento (PR D4)', () => {
  it('COLETA_NUMEROS_ATIVA ausente ou vazia: desligada fora da demonstração, ligada em demonstração; valor explícito vence nos dois sentidos', () => {
    expect(carregarAmbiente(valido()).COLETA_NUMEROS_ATIVA).toBe(false);
    expect(carregarAmbiente({ ...valido(), COLETA_NUMEROS_ATIVA: '' }).COLETA_NUMEROS_ATIVA).toBe(false);
    expect(carregarAmbiente({ ...valido(), MODO_DEMONSTRACAO: 'true' }).COLETA_NUMEROS_ATIVA).toBe(true);
    expect(carregarAmbiente({ ...valido(), COLETA_NUMEROS_ATIVA: 'true' }).COLETA_NUMEROS_ATIVA).toBe(true);
    expect(carregarAmbiente({ ...valido(), MODO_DEMONSTRACAO: 'true', COLETA_NUMEROS_ATIVA: 'false' }).COLETA_NUMEROS_ATIVA).toBe(false);
    expect(() => carregarAmbiente({ ...valido(), COLETA_NUMEROS_ATIVA: 'sim' })).toThrow(/COLETA_NUMEROS_ATIVA/);
  });
});
