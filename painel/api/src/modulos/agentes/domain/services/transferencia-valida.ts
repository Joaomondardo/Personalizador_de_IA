import { HABILIDADE_TRANSFERIR_ATENDENTE, HABILIDADE_TRANSFERIR_EQUIPE } from '../../../../compartilhado/domain/config-acoes';
import type { PendenciaDestino } from './conferir-destinos';

/** As duas habilidades que passam o atendimento para uma pessoa (equipe ou atendente). */
export const HABILIDADES_DE_TRANSFERIR: readonly string[] = [HABILIDADE_TRANSFERIR_EQUIPE, HABILIDADE_TRANSFERIR_ATENDENTE];

/**
 * Transferência válida (Passo 2, "Respostas padrão", João 21/12): permitida no catálogo E ligada no agente E com destino válido.
 * - permitida: o perfil não deixa a habilidade oculta (`habilidades[chave]` existe e não é 'oculto');
 * - ligada: a chave está em `habilidades.ativas`;
 * - destino válido: o Uppchannel não disse que o destino da habilidade sumiu (pendência `bloqueante` do conferidor de destinos). Canal fora do
 *   ar é só aviso e não derruba a transferência.
 * Basta uma das duas habilidades valer. Função pura.
 */
export function transferenciaValida(
  ativas: readonly string[],
  perfil: { habilidades: Readonly<Record<string, string>> },
  destinos: readonly PendenciaDestino[] | undefined,
): boolean {
  return HABILIDADES_DE_TRANSFERIR.some((chave) => {
    const nivel = perfil.habilidades[chave];
    if (nivel === undefined || nivel === 'oculto') return false;
    if (!ativas.includes(chave)) return false;
    return !(destinos ?? []).some((d) => d.habilidade === chave && d.bloqueante);
  });
}
