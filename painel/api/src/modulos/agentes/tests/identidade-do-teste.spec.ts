import { describe, expect, it } from 'vitest';
import { identidadeDoTeste, impressaoDaEmpresa } from '../domain/services/identidade-do-teste';

// EMP-4 (DEV-364), indicador de "testada": mudar o rascunho da empresa deixa o agente "não testado" (João, 18/12, como dono da E5;
// respostas, seção 5.4, item 56). O teste usa o rascunho da empresa, então ele entra na identidade do que foi testado.
describe('identidade do teste (agente + rascunho da empresa)', () => {
  const empresa = { dados: 'Dados da empresa:\nEmpresa: Loja', publicoAlvo: 'Contatos.' };

  it('a impressão da empresa muda quando muda o texto que entra nas instruções', () => {
    expect(impressaoDaEmpresa(empresa)).toBe(impressaoDaEmpresa({ ...empresa }));
    expect(impressaoDaEmpresa({ ...empresa, dados: 'Dados da empresa:\nEmpresa: Loja 2' })).not.toBe(impressaoDaEmpresa(empresa));
    expect(impressaoDaEmpresa({ ...empresa, publicoAlvo: 'Outros.' })).not.toBe(impressaoDaEmpresa(empresa));
  });

  it('não confunde os dois campos da empresa', () => {
    expect(impressaoDaEmpresa({ dados: 'ab', publicoAlvo: 'c' })).not.toBe(impressaoDaEmpresa({ dados: 'a', publicoAlvo: 'bc' }));
  });

  it('a identidade do teste muda com o agente ou com a empresa, e é estável para a mesma dupla', () => {
    const e1 = impressaoDaEmpresa(empresa);
    const e2 = impressaoDaEmpresa({ ...empresa, publicoAlvo: 'Outros.' });
    expect(identidadeDoTeste('agente-1', e1)).toBe(identidadeDoTeste('agente-1', e1));
    expect(identidadeDoTeste('agente-1', e1)).not.toBe(identidadeDoTeste('agente-2', e1));
    expect(identidadeDoTeste('agente-1', e1)).not.toBe(identidadeDoTeste('agente-1', e2));
    expect(identidadeDoTeste('agente-1', e1)).not.toBe('agente-1');
  });
});
