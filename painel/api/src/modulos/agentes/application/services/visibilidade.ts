import { ehCampoHorario } from '../../../../compartilhado/domain/horario';
import type { PerfilProjetado } from '../../../perfis/application/api/perfis.api';

/** O que o papel enxerga do perfil: MASTER e UPP veem tudo; o cliente só o que `projetarParaPapel` deixou. */
export function campoVisivel(perfil: PerfilProjetado, ehUpp: boolean, campo: string, referencia?: string): boolean {
  if (ehUpp) return true;
  // O horário da equipe não tem folha de permissão: toda conta que edita o rascunho o vê.
  if (ehCampoHorario(campo)) return true;
  // A configuração das ações não tem folha própria: vale a visibilidade da habilidade a que pertence (a referência da pendência).
  if (campo === 'habilidades.acoes') return referencia !== undefined && referencia in perfil.habilidades;
  if (!(campo in perfil.permissoes)) return false;
  if (campo === 'habilidades.ativas' && referencia) return referencia in perfil.habilidades;
  return true;
}
