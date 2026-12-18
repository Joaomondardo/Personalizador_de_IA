import { describe, expect, it } from 'vitest';
import { CAMPOS_COM_LIMITE, CAMPOS_PERMISSAO } from '../domain/config-agente';
import { configVazia, normalizarConfig } from '../domain/config-padrao';
import { hashRascunho } from '../domain/hash';
import { textosDoCliente } from '../domain/services/estimativa-consumo';
import { compilarPrompt } from '../domain/services/prompt-compiler';
import { DEFINICAO_CAMPOS } from '../../perfis/domain/campos';
import { configDeTeste, entradaDeTeste } from './fixtures';

// TOM-2 (DEV-362): em `tom` fica só `preset`. Saem `tom.exemplo`, `tom.formato` e `tom.notas` da configuração, das folhas de
// permissão, dos limites, do compilador e da estimativa (João, 18/12; respostas, seções 5.3, itens 11 e 19, e 5.4).
const REMOVIDOS = ['tom.exemplo', 'tom.formato', 'tom.notas'] as const;

/** Config com as chaves antigas de `tom`, como um rascunho gravado antes do TOM-2. */
const comChavesAntigas = () =>
  normalizarConfig({ ...configDeTeste(), tom: { preset: 'consultivo', formato: 'curta', exemplo: 'Exemplo antigo do cliente.', notas: 'Nota antiga do cliente.' } });

describe('TOM-2: em tom fica só preset', () => {
  it('a configuração nova tem só tom.preset', () => {
    expect(configVazia().tom).toEqual({ preset: 'proximo' });
  });

  it('os três campos saem das folhas de permissão, dos limites e da tabela de campos do perfil', () => {
    for (const campo of REMOVIDOS) {
      expect(CAMPOS_PERMISSAO as readonly string[]).not.toContain(campo);
      expect(CAMPOS_COM_LIMITE as readonly string[]).not.toContain(campo);
      expect(Object.keys(DEFINICAO_CAMPOS)).not.toContain(campo);
    }
    expect(CAMPOS_PERMISSAO).toContain('tom.preset');
  });

  it('o compilador não monta "Exemplo de resposta do cliente", "Formato das respostas" nem "Notas de tom", mesmo com as chaves antigas', () => {
    const { prompt } = compilarPrompt(entradaDeTeste(comChavesAntigas()));
    for (const t of ['Exemplo de resposta do cliente', 'Exemplo de resposta', 'Formato das respostas', 'Notas de tom', 'Exemplo antigo do cliente.', 'Nota antiga do cliente.']) {
      expect(prompt).not.toContain(t);
    }
    expect(prompt).toContain('## Tom de voz');
  });

  it('a estimativa não conta mais tom.exemplo nem tom.notas', () => {
    const campos = textosDoCliente(comChavesAntigas()).map((t) => t.campo);
    expect(campos).not.toContain('tom.exemplo');
    expect(campos).not.toContain('tom.notas');
  });

  it('o tom entra no hash do rascunho: trocar o preset muda o hash', () => {
    const vinculos: never[] = [];
    const proximo = configDeTeste({ tom: { preset: 'proximo' } });
    const formal = configDeTeste({ tom: { preset: 'formal' } });
    expect(hashRascunho(proximo, vinculos)).not.toBe(hashRascunho(formal, vinculos));
  });
});
