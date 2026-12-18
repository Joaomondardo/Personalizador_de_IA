import { describe, expect, it } from 'vitest';
import { idSchema } from '../presentation/schemas/acesso.schema';

describe('SEC-B6: idSchema normaliza o UUID para minúsculas', () => {
  it('UUID em maiúsculas sai em minúsculas (a chave do cache e do banco é sempre minúscula)', () => {
    const maiusculo = '3F2504E0-4F89-41D3-9A0C-0305E82C3301';
    expect(idSchema.parse(maiusculo)).toBe(maiusculo.toLowerCase());
    expect(idSchema.parse(maiusculo.toLowerCase())).toBe(maiusculo.toLowerCase());
  });
  it('valor que não é UUID continua recusado', () => {
    for (const v of ['', 'abc', '3f2504e0-4f89-41d3-9a0c-0305e82c330']) expect(idSchema.safeParse(v).success).toBe(false);
  });
});
