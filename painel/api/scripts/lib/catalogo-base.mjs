// Dados sem os quais o produto não funciona (habilidades e configurações globais). Usado pelo seed e pelo
// bootstrap de produção. Idempotente: ON CONFLICT DO NOTHING nunca sobrescreve o que a Upp já ajustou.
import { OBRIGATORIOS_FIXOS, REGRAS_PROTEGIDAS, SETTINGS_PADRAO, catalogoHabilidades, idFixo, perfisDeProducao } from './seed-dados.mjs';

/** Perfis com id fixo; `ON CONFLICT DO NOTHING` preserva o que a Upp editou. `todasEmpresas` false = sem vínculo com empresa. */
export async function inserirPerfis(cliente, lista, { todasEmpresas }) {
  // A coluna `selos` nasce na migração 0017. Os testes de migração anteriores a ela inserem os perfis num banco que ainda não a tem.
  const temSelos = ((await cliente.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'agent_profiles' AND column_name = 'selos'`,
  )).rowCount ?? 0) > 0;
  let novas = 0;
  for (const p of lista) {
    const r = await cliente.query(
      `INSERT INTO agent_profiles (id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas,
         situacao_catalogo, objetivos, obrigatorios, cards_base, metodo${temSelos ? ', selos' : ''}, atualizado_em)
       VALUES ($1, $2, $3, $4, 'português do Brasil', $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, true, $10,
         $11::"SituacaoCatalogo", $12::jsonb, $13::jsonb, $14::jsonb, $15${temSelos ? ', $16::jsonb' : ''}, now())
       ON CONFLICT DO NOTHING`,
      [idFixo(`perfil:${p.chave}`), p.nome, p.descricao, p.funcao, JSON.stringify(REGRAS_PROTEGIDAS), JSON.stringify(p.padroes),
        JSON.stringify(p.permissoes), JSON.stringify(p.habilidades), JSON.stringify(p.limites), todasEmpresas,
        p.situacaoCatalogo ?? 'RASCUNHO', JSON.stringify(p.objetivos ?? []), JSON.stringify(p.obrigatorios ?? OBRIGATORIOS_FIXOS), JSON.stringify(p.cardsBase ?? []), p.metodo ?? '',
        ...(temSelos ? [JSON.stringify(p.selos ?? [])] : [])],
    );
    novas += r.rowCount ?? 0;
  }
  return novas;
}

/** Modelo do catálogo do cliente (chave `catalogo-...`); os demais são os perfis de demonstração. */
export const ehModeloDoCatalogo = (p) => p.chave.startsWith('catalogo-');

/**
 * Em produção (`apenasImplementadas`) cria também os perfis padrão: os modelos do catálogo para todas as empresas e os de demonstração
 * sem vínculo com empresa.
 * @param cliente cliente pg conectado como dono do esquema
 * @param opcoes.apenasImplementadas só as habilidades com código (produção)
 * @returns linhas novas por tabela
 */
export async function aplicarCatalogoBase(cliente, { apenasImplementadas = false } = {}) {
  const inseridos = { skills: 0, settings: 0, agent_profiles: 0 };
  for (const h of catalogoHabilidades({ apenasImplementadas })) {
    const r = await cliente.query(
      `INSERT INTO skills (chave, nome, descricao, tipo, fase, implementada, habilitada, ordem, atualizado_em)
       VALUES ($1, $2, $3, $4, $5, $6, true, $7, now()) ON CONFLICT DO NOTHING`,
      [h.chave, h.nome, h.descricao, h.tipo, h.fase, h.implementada, h.ordem],
    );
    inseridos.skills += r.rowCount ?? 0;
  }
  for (const s of SETTINGS_PADRAO) {
    const r = await cliente.query(
      `INSERT INTO settings (chave, valor, atualizado_em) VALUES ($1, $2::jsonb, now()) ON CONFLICT DO NOTHING`,
      [s.chave, JSON.stringify(s.valor)],
    );
    inseridos.settings += r.rowCount ?? 0;
  }
  if (apenasImplementadas) {
    // QA de 21/12, achado 1: os modelos do catálogo nascem liberados para TODAS as empresas (o Gestor de Relatórios nasceu sem empresa
    // nenhuma e nenhum cliente o via). O que o cliente vê é decidido pela situação no catálogo (PUBLICADO ou RASCUNHO). Os perfis de
    // demonstração continuam sem vínculo com empresa. Perfil que já existe não muda (ON CONFLICT DO NOTHING).
    const lista = perfisDeProducao();
    inseridos.agent_profiles =
      (await inserirPerfis(cliente, lista.filter((p) => !ehModeloDoCatalogo(p)), { todasEmpresas: false })) +
      (await inserirPerfis(cliente, lista.filter(ehModeloDoCatalogo), { todasEmpresas: true }));
  }
  return inseridos;
}
