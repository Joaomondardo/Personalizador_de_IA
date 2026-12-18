import type { ModeloEntrada } from './provedores';

/**
 * Modelos da OpenAI oferecidos para marcar no cadastro de provedor.
 * Lista mantida a mao: confira os identificadores na documentacao da OpenAI antes de incluir ou retirar um modelo.
 * `esforcos` vazio = modelo sem raciocinio.
 */
export const MODELOS_OPENAI: ReadonlyArray<ModeloEntrada & { descricao: string }> = [
  { id: 'gpt-5.6-sol', nome: 'GPT-5.6 Sol', esforcos: ['low', 'medium', 'high'], descricao: 'O mais capaz da família GPT-5.6, com raciocínio. Custo mais alto.' },
  { id: 'gpt-5.6-terra', nome: 'GPT-5.6 Terra', esforcos: ['low', 'medium', 'high'], descricao: 'Equilíbrio entre qualidade e custo, com raciocínio.' },
  { id: 'gpt-5.6-luna', nome: 'GPT-5.6 Luna', esforcos: ['low', 'medium', 'high'], descricao: 'O mais barato e rápido da família GPT-5.6. Bom para alto volume.' },
  { id: 'gpt-5', nome: 'GPT-5',esforcos: ['low', 'medium', 'high'], descricao: 'Mais capaz, com raciocínio. Custo mais alto.' },
  { id: 'gpt-5-mini', nome: 'GPT-5 mini', esforcos: ['low', 'medium', 'high'], descricao: 'Equilíbrio entre qualidade e custo, com raciocínio.' },
  { id: 'gpt-5-nano', nome: 'GPT-5 nano', esforcos: ['low', 'medium', 'high'], descricao: 'O mais barato e rápido da família GPT-5.' },
  { id: 'gpt-4.1', nome: 'GPT-4.1', esforcos: [], descricao: 'Sem raciocínio. Bom para respostas diretas.' },
  { id: 'gpt-4.1-mini', nome: 'GPT-4.1 mini', esforcos: [], descricao: 'Sem raciocínio, mais barato.' },
  { id: 'gpt-4o', nome: 'GPT-4o', esforcos: [], descricao: 'Sem raciocínio. Geração anterior.' },
  { id: 'gpt-4o-mini', nome: 'GPT-4o mini', esforcos: [], descricao: 'Sem raciocínio, geração anterior, mais barato.' },
];
