// Textos do passo a passo da ligação com o Uppchannel, num lugar só: a tela Integração e a janela do endereço leem daqui.
// PENDENTE (Upp): os dois caminhos exatos no Uppchannel, para completar em `gerarChave` e em `cadastrarEndereco`. Nenhum nome de menu é escrito
// antes da resposta. O nome técnico fica só aqui, entre parênteses (E7.3).
const gerarChave = 'Gere a chave de acesso (no Uppchannel, "token").';
const cadastrarEndereco = 'Cadastre o endereço no canal (no Uppchannel, "webhook").';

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
