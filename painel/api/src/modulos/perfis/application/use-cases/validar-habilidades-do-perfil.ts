import { ErroValidacao, type ProblemaCampo } from '../../../../compartilhado/domain/erros';
import type { HabilidadesApi } from '../../../habilidades/application/api/habilidades.api';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { DefinicaoPerfil } from '../../domain/perfil';

/**
 * Confere com o catálogo (módulo habilidades): o mapa `habilidades` só cita chaves existentes
 * (as de fase 2 podem ficar ocultas), o mesmo vale para `quandoUsar`, e `padroes.habilidades.ativas` só traz habilidades funcionais.
 */
export async function validarHabilidadesDoPerfil(
  ctx: ContextoAcesso,
  habilidades: HabilidadesApi,
  def: DefinicaoPerfil,
): Promise<void> {
  const problemas: ProblemaCampo[] = [];
  const secao = def.padroes.habilidades;
  const ativas: string[] =
    typeof secao === 'object' && secao !== null && Array.isArray((secao as { ativas?: unknown }).ativas)
      ? ((secao as { ativas: unknown[] }).ativas.filter((k) => typeof k === 'string') as string[])
      : [];

  const resultado = await habilidades.validarChaves(ctx, [...Object.keys(def.habilidades), ...Object.keys(def.quandoUsar ?? {}), ...ativas]);
  const invalidas = new Map(resultado.invalidas.map((i) => [i.chave, i.motivo]));

  for (const chave of Object.keys(def.habilidades)) {
    if (invalidas.get(chave) === 'INEXISTENTE') {
      problemas.push({ campo: `habilidades.${chave}`, mensagem: 'Esta habilidade não existe no catálogo.' });
    }
  }
  for (const chave of Object.keys(def.quandoUsar ?? {})) {
    if (invalidas.get(chave) === 'INEXISTENTE') problemas.push({ campo: `quandoUsar.${chave}`, mensagem: 'Esta habilidade não existe no catálogo.' });
  }
  for (const chave of ativas) {
    const motivo = invalidas.get(chave);
    if (motivo) {
      problemas.push({
        campo: 'padroes.habilidades.ativas',
        mensagem:
          motivo === 'INEXISTENTE'
            ? `A habilidade "${chave}" não existe no catálogo.`
            : `A habilidade "${chave}" ainda não está disponível e não pode vir ativa por padrão.`,
      });
    }
  }
  if (problemas.length) throw new ErroValidacao('Confira as habilidades do perfil.', problemas);
}
