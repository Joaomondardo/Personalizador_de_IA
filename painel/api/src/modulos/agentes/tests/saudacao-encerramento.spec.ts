import { describe, expect, it } from 'vitest';
import { sugerir } from '../../../compartilhado/domain/sugestoes-tom';
import { TOM_PADRAO } from '../../../compartilhado/domain/tons';
import { CAMPOS_COM_LIMITE as COM_LIMITE_PERFIS, DEFINICAO_CAMPOS } from '../../perfis/domain/campos';
import { CAMPOS_COM_LIMITE, CAMPOS_PERMISSAO } from '../domain/config-agente';
import { configVazia } from '../domain/config-padrao';
import { hashRascunho } from '../domain/hash';
import { configDeTeste } from './fixtures';

// SAU-2 (DEV-364): `identidade.saudacao` e `identidade.encerramento` na configuração do agente. Limite fixo de 119 caracteres, que não
// vem do perfil (fora de CAMPOS_COM_LIMITE). Encerramento opcional (João, 18/12; respostas, seções 5.3, itens 9 e 20, e 5.4, item 38).
const CAMPOS = ['identidade.saudacao', 'identidade.encerramento'] as const;

describe('SAU-2: saudação e encerramento na configuração', () => {
  it('a configuração nova nasce com a sugestão do tom padrão, com os marcadores intactos', () => {
    const { identidade, tom } = configVazia();
    expect(tom.preset).toBe(TOM_PADRAO);
    const sugestao = sugerir(TOM_PADRAO);
    expect(identidade.saudacao).toBe(sugestao.saudacao);
    expect(identidade.encerramento).toBe(sugestao.encerramento);
    expect(identidade.saudacao).toContain('{{nome}}');
    expect(identidade.saudacao).toContain('{{empresa}}');
  });

  it('os dois campos são folhas de permissão do tipo texto, mas não têm limite no perfil', () => {
    for (const campo of CAMPOS) {
      expect(CAMPOS_PERMISSAO).toContain(campo);
      expect(DEFINICAO_CAMPOS[campo]).toEqual({ tipo: 'texto' });
      expect(CAMPOS_COM_LIMITE as readonly string[]).not.toContain(campo);
      expect(COM_LIMITE_PERFIS as readonly string[]).not.toContain(campo);
    }
  });

  it('os dois entram no hash do rascunho; encerramento vazio é um valor próprio', () => {
    const vinculos: never[] = [];
    const base = configDeTeste();
    const h = hashRascunho(base, vinculos);
    expect(hashRascunho({ ...base, identidade: { ...base.identidade, saudacao: 'Oi, {{nome}} aqui.' } }, vinculos)).not.toBe(h);
    expect(hashRascunho({ ...base, identidade: { ...base.identidade, encerramento: '' } }, vinculos)).not.toBe(h);
  });
});
