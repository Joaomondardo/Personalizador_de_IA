// Textos da etapa "Tom e identidade" (TOM-4, SAU-5 e E4.2). Único lugar destes textos no web.
//
// PENDENTE: AGUARDANDO APROVAÇÃO DA UPP. Copiados sem mudança de docs/rascunhos/textos-para-aprovacao-upp-parte-2.md
// (seção 1: ajuda dos marcadores; seção 3: pergunta da troca de tom; seção 4: pendência de saudação vazia) e da parte 1,
// seção 1 (pergunta usada nos exemplos de tom). Os tons, os exemplos e as sugestões de saudação e encerramento vêm da API
// (`catalogoTons`), não daqui.

/** Pergunta mostrada antes do exemplo de resposta de cada tom (parte 1, seção 1). */
export const PERGUNTA_EXEMPLO_TOM = 'Oi, vocês podem me ajudar com uma dúvida?';

/** Título da área só de leitura com o exemplo do tom (nome do item na parte 1, seção 1). */
export const TITULO_EXEMPLO_TOM = 'Exemplo de resposta';

/** Ajuda dos campos Saudação e Encerramento (parte 2, seção 1). */
export const AJUDA_MARCADORES = '{{nome}} vira o nome do agente e {{empresa}} vira o nome da empresa em cada conversa. Se você mudar um dos dois, o texto acompanha.';

/** Aviso no campo quando a saudação está vazia (parte 2, seção 4; a pendência de publicação é da API, SAU-3). */
export const AVISO_SAUDACAO_VAZIA = 'Escreva a saudação que o agente usa no início da conversa.';

/** Botão que devolve o texto à sugestão do tom atual. PENDENTE: o rascunho diz só que o cliente "pode voltar à sugestão". */
export const VOLTAR_A_SUGESTAO = 'Voltar à sugestão';

/** Botões que põem o nome no texto (E4.2; os rótulos são do pedido do João de 22/12). */
export const INSERIR_NOME_DO_AGENTE = '+ nome do agente';
export const INSERIR_NOME_DA_EMPRESA = '+ nome da empresa';

// PROPOSTA, aguardando o João (docs/especificacoes/textos-para-aprovar.md, seção 30).
/** Aviso quando o marcador não cabe no texto. */
export const NAO_CABE = (limite: number) => `Não cabe: o texto passaria de ${limite} caracteres.`;
/** Prévia da saudação e do encerramento, montada na tela. */
export const TITULO_PREVIA = 'Prévia das mensagens';
export const NOTA_PREVIA = 'O agente usa estes textos como base e pode variar as palavras em cada conversa.';
/** No lugar do nome, enquanto o agente está sem nome (já existia no exemplo da assinatura). */
export const NOME_VAZIO = 'Nome do agente';

/** Pergunta da troca de tom com texto editado (parte 2, seção 3), uma versão para cada caso. */
export const PERGUNTA_TROCA_TOM = {
  saudacao: {
    titulo: 'Trocar também a saudação?',
    descricao: 'Você editou a saudação deste agente.',
    /** Só quando o outro texto foi mesmo trocado (encerramento vazio continua vazio e não é trocado). */
    outroTrocado: 'O encerramento já foi trocado pela sugestão do novo tom.',
    usar: 'Usar a sugestão do novo tom',
    manter: 'Manter a minha saudação',
  },
  encerramento: {
    titulo: 'Trocar também o encerramento?',
    descricao: 'Você editou o encerramento deste agente.',
    outroTrocado: 'A saudação já foi trocada pela sugestão do novo tom.',
    usar: 'Usar a sugestão do novo tom',
    manter: 'Manter o meu encerramento',
  },
  ambos: {
    titulo: 'Trocar também a saudação e o encerramento?',
    descricao: 'Você editou a saudação e o encerramento deste agente. O novo tom tem sugestões próprias para esses textos.',
    outroTrocado: '',
    usar: 'Usar as sugestões do novo tom',
    manter: 'Manter os meus textos',
  },
} as const;
