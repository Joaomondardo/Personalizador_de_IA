// Valor que a API grava e aceita para o canal Uppchannel (campo `canalTipo`), igual ao do painel
// (painel/api/src/compartilhado/domain/canal-uppchannel.ts). Na tela aparece só o rótulo "Uppchannel".
export const CANAL_UPPCHANNEL = 'uppchannel';

export const ROTULO_CANAL: Record<string, string> = {
  [CANAL_UPPCHANNEL]: 'Uppchannel',
  simulado: 'Canal simulado',
};
