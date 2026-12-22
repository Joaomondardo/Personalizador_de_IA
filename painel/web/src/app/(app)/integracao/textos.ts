// Textos do passo a passo da ligação com o Uppchannel, num lugar só: a tela Integração e a janela do endereço leem daqui.
// Caminhos no Uppchannel: docs/mapeamentos/caminhos-no-uppchannel.md (22/12). O nome técnico fica só aqui, entre parênteses (E7.3).
const gerarChave = 'Gere a chave de acesso (no Uppchannel, "token"): em Ajustes > Integrações, abra “Integração via API”, clique em “Configurar” e depois em “Novo”.';
const cadastrarEndereco = 'Cadastre o endereço no canal (no Uppchannel, "webhook"): em Apps > Chatbot, abra o chatbot do canal e cole o endereço no passo que envia as mensagens.';

export const PASSOS = {
  /** Integração, enquanto não há chave guardada. */
  enviar: [
    gerarChave,
    'Cole a chave no campo abaixo e clique em “Guardar chave”.',
    'Depois de guardada, só os 4 últimos caracteres aparecem.',
    'Em “O que está ligado”, clique em “Testar ligação” para saber se a chave vale.',
  ],
  receber: ['Publique o agente.', 'Em “O que está ligado”, clique em “Gerar endereço de ligação”.', 'Copie o endereço.', cadastrarEndereco],
  /** Janela do endereço, com ele já gerado. */
  janelaDoEndereco: ['Copie o endereço de ligação acima.', cadastrarEndereco],
} as const;
