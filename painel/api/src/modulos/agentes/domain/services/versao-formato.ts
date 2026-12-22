// Versão do formato das instruções (item 3.4). O texto que o compilador monta (frases fixas, regras padrão, ordem dos blocos, texto das
// habilidades) é código nosso: mudá-lo muda o comportamento de todo agente, e uma versão já publicada guarda o texto de quando foi publicada.
// A identidade de comportamento (`identidadeDeComportamento`) inclui este número: subir o formato faz o painel avisar "publique de novo"
// em todo agente publicado e pedir novo teste, sem precisar comparar texto.
//
// REGRA: suba o formato quando uma mudança no texto fixo ALTERA O COMPORTAMENTO do agente (regra nova ou removida, habilidade com outro
// efeito, instrução de ferramenta diferente). Reordenar blocos ou reescrever sem mudar o sentido NÃO sobe.
// COMO SUBIR: acrescente uma linha ao fim do registro abaixo (número seguinte, data e motivo em uma frase). O teste de referência
// (`tests/formato-referencia.spec.ts`) falha quando o texto compilado muda e obriga a decidir: subir o formato ou só atualizar o retrato.

export interface VersaoFormato {
  numero: number;
  /** AAAA-MM-DD. */
  data: string;
  motivo: string;
}

export const REGISTRO_VERSOES_FORMATO: readonly VersaoFormato[] = [
  { numero: 1, data: '2026-12-15', motivo: 'Habilidades separadas: uma por ação, com liga e desliga próprio.' },
  { numero: 2, data: '2026-12-16', motivo: 'Descrição das habilidades só na definição da ferramenta: o prompt traz uma linha de uso por habilidade e uma regra comum das ações.' },
  { numero: 3, data: '2026-12-19', motivo: 'Consultar a base não impede mais responder com os dados da empresa: a linha de uso da habilidade passa a citar "Dados da empresa" como fonte válida.' },
];

// EXCEÇÃO À REGRA (decisão do João, 21/12): a instrução de preço atualizado (`INSTRUCAO_PRECO_ATUALIZADO` no prompt-compiler) muda o
// comportamento, mas NÃO sobe o formato, para o aviso "Publique de novo" não aparecer nos agentes já publicados. Cada agente recebe a regra
// na próxima publicação. Teste: `tests/preco-atualizado.spec.ts` (agente publicado antes continua sem o aviso).

// EXCEÇÃO À REGRA (SAU-4, decisão do João, 22/12): a seção da saudação e do encerramento (`secaoSaudacao` no prompt-compiler) também muda o
// comportamento e também NÃO sobe o formato, pelo mesmo motivo. Cada agente recebe a seção na próxima publicação; as versões gravadas não
// mudam. Teste: `tests/saudacao-nas-instrucoes.spec.ts`.

// EXCEÇÃO À REGRA (item 10 da entrega "habilidades quando usar", João, 22/12): a instrução do horário passa a mandar ler a linha "Equipe agora",
// calculada pelo motor, em vez de fazer a conta. NÃO sobe o formato: a linha só entra em versão compilada com a instrução nova, então o agente
// publicado antes continua exatamente como está até ser publicado de novo. Teste: `motor/tests/test_execucao.py`.

// EXCEÇÃO À REGRA (E4.8, João, 22/12): o texto "quando usar" de cada habilidade, do agente do catálogo, entra no lugar de "SOMENTE quando as
// instruções mandarem" e muda o comportamento, mas NÃO sobe o formato e fica FORA da identidade (`PerfilParaCompilar.quandoUsar`). Senão, a
// migração 0024, que grava os textos, faria "Publique de novo" aparecer em todos os agentes desses modelos. Cada agente recebe o texto, e as
// mudanças que a Upp fizer nele, na próxima publicação. Teste: `tests/quando-usar-nas-instrucoes.spec.ts`.

/** Derivada do registro: nunca desalinha dele. */
export const VERSAO_FORMATO = REGISTRO_VERSOES_FORMATO[REGISTRO_VERSOES_FORMATO.length - 1]!.numero;
