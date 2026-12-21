import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { REGRAS_PROTEGIDAS_PADRAO } from '../domain/campos';
import { configBase, LIMITES_BASE, perfilBase } from './fixtures';

export interface PerfilSemente {
  nome: string;
  /** Empresas com vínculo individual (`profile_tenants`). */
  tenantIds?: string[];
  todasEmpresas?: boolean;
  situacaoCatalogo?: 'PUBLICADO' | 'RASCUNHO';
  ativo?: boolean;
}

/** Modelo do catálogo gravado direto no banco, pelo dono, para testes em banco descartável. Devolve o id. */
export async function inserirPerfil(dono: pg.Client, p: PerfilSemente): Promise<string> {
  const id = randomUUID();
  const base = perfilBase();
  await dono.query(
    `INSERT INTO agent_profiles (id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas, situacao_catalogo, atualizado_em)
     VALUES ($1,$2,'',$3,'português do Brasil',$4,$5,$6,$7,$8,$9,$10,$11,now())`,
    [
      id,
      p.nome,
      `Função interna de ${p.nome}`,
      JSON.stringify(REGRAS_PROTEGIDAS_PADRAO),
      JSON.stringify(configBase()),
      JSON.stringify(base.permissoes),
      JSON.stringify(base.habilidades),
      JSON.stringify(LIMITES_BASE),
      p.ativo ?? true,
      p.todasEmpresas ?? false,
      p.situacaoCatalogo ?? 'PUBLICADO',
    ],
  );
  for (const tenantId of p.tenantIds ?? []) await dono.query('INSERT INTO profile_tenants (profile_id, tenant_id) VALUES ($1,$2)', [id, tenantId]);
  return id;
}
