import { type PipeTransform } from '@nestjs/common';
import { type ZodTypeAny, z } from 'zod';
import { ErroValidacao } from '../domain/erros';

// Mensagens padrão do zod em pt-BR, para o texto que chega ao lado do campo.
z.setErrorMap((issue, ctx) => {
  switch (issue.code) {
    case 'invalid_type':
      return { message: issue.received === 'undefined' ? 'Campo obrigatório.' : 'Valor inválido.' };
    case 'too_small':
      return { message: issue.type === 'string' ? `Use pelo menos ${issue.minimum} caractere(s).` : 'Valor abaixo do mínimo.' };
    case 'too_big':
      return { message: issue.type === 'string' ? `Use no máximo ${issue.maximum} caracteres.` : 'Valor acima do máximo.' };
    case 'invalid_string':
      return { message: issue.validation === 'email' ? 'Informe um e-mail válido.' : 'Formato inválido.' };
    case 'invalid_enum_value':
      return { message: 'Opção inválida.' };
    case 'unrecognized_keys':
      return { message: 'Campo não reconhecido.' };
    default:
      return { message: ctx.defaultError };
  }
});

/** Valida corpo, query ou parâmetro com um schema zod: `@Body(new PipeZod(schema))`. */
export class PipeZod<T extends ZodTypeAny> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(valor: unknown): z.infer<T> {
    const resultado = this.schema.safeParse(valor);
    if (resultado.success) return resultado.data;
    throw new ErroValidacao(
      'Confira os campos destacados.',
      resultado.error.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message })),
    );
  }
}
