// Dados sem os quais o produto não funciona (habilidades e configurações globais). Usado pelo seed e pelo
// bootstrap de produção. Idempotente: ON CONFLICT DO NOTHING nunca sobrescreve o que a Upp já ajustou.
import { OBRIGATORIOS_FIXOS, REGRAS_PROTEGIDAS, SETTINGS_PADRAO, catalogoHabilidades, idFixo, perfisDeProducao } from './seed-dados.mjs';

/** Perfis com id fixo; `ON CONFLICT DO NOTHING` preserva o que a Upp editou. `todasEmpresas` false = sem vínculo com empresa. */
export async function inserirPerfis(cliente, lista, { todasEmpresas }) {
  // `selos` nasce na migração 0017 e `quando_usar` na 0024. Os testes de migração anteriores a elas inserem os perfis num banco sem as colunas.
  const colunas = new Set((await cliente.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'agent_profiles'`,
  )).rows.map((l) => l.column_name));
  const extras = [['selos', (p) => p.selos ?? []], ['quando_usar', (p) => p.quandoUsar ?? {}]].filter(([coluna]) => colunas.has(coluna));
  let novas = 0;
  for (const p of lista) {
    const r = await cliente.query(
      `INSERT INTO agent_profiles (id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas,
         situacao_catalogo, objetivos, obrigatorios, cards_base, metodo${extras.map(([coluna]) => `, ${coluna}`).join('')}, atualizado_em)
       VALUES ($1, $2, $3, $4, 'português do Brasil', $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, true, $10,
         $11::"SituacaoCatalogo", $12::jsonb, $13::jsonb, $14::jsonb, $15${extras.map((_, i) => `, $${16 + i}::jsonb`).join('')}, now())
       ON CONFLICT DO NOTHING`,
      [idFixo(`perfil:${p.chave}`), p.nome, p.descricao, p.funcao, JSON.stringify(REGRAS_PROTEGIDAS), JSON.stringify(p.padroes),
        JSON.stringify(p.permissoes), JSON.stringify(p.habilidades), JSON.stringify(p.limites), todasEmpresas,
        p.situacaoCatalogo ?? 'RASCUNHO', JSON.stringify(p.objetivos ?? []), JSON.stringify(p.obrigatorios ?? OBRIGATORIOS_FIXOS), JSON.stringify(p.cardsBase ?? []), p.metodo ?? '',
        ...extras.map(([, ler]) => JSON.stringify(ler(p)))],
    );
    novas += r.rowCount ?? 0;
  }
  return novas;
}

/**
 * O Gestor de Relatórios chegou ao servidor depois dos outros, com a IA padrão sem provedor. Sem provedor, ou com um que não existe, ele fica com
 * a IA padrão do Suporte, se a do Suporte valer. Mesma regra da migração 0024; nunca toca agente já criado.
 */
export async function corrigirIaDoGestorDeRelatorios(cliente) {
  const r = await cliente.query(
    `UPDATE agent_profiles r SET padroes = jsonb_set(r.padroes, '{ia}', s.padroes->'ia'), atualizado_em = now()
       FROM agent_profiles s
      WHERE r.id = $1 AND s.id = $2
        AND NOT EXISTS (SELECT 1 FROM providers p WHERE p.id::text = r.padroes->'ia'->>'provedorId')
        AND EXISTS (SELECT 1 FROM providers p WHERE p.id::text = s.padroes->'ia'->>'provedorId')`,
    [idFixo('perfil:catalogo-gestor-relatorios'), idFixo('perfil:catalogo-suporte')],
  );
  return r.rowCount ?? 0;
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
    await corrigirIaDoGestorDeRelatorios(cliente);
  }
  return inseridos;
}
