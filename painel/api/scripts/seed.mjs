// Seed idempotente (roda como dono do esquema). Reaplicar não duplica nem sobrescreve nada:
// toda linha tem id determinístico e usa ON CONFLICT DO NOTHING.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { aplicarCatalogoBase, corrigirIaDoGestorDeRelatorios, inserirPerfis } from './lib/catalogo-base.mjs';
import {
  EQUIPES, FAIXA_ECONOMICA_NO_CATALOGO, PROVEDOR_DEMONSTRACAO, PROVEDOR_OPENAI, TENANTS, idDoTenant, idFixo, perfis,
  aceitaPessoasFicticias, concederMastersFicticios, criarContaUpp, criarRascunhoEmpresa, definirSinalPessoasFicticias, idDaContaUpp,
} from './lib/seed-dados.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(aqui, '..', '..', '..', '.env'), quiet: true });

function exigir(nome) {
  const v = process.env[nome];
  if (!v) throw new Error(`Variável ${nome} ausente no .env`);
  return v;
}

const demonstracao = process.env.MODO_DEMONSTRACAO === 'true';
// SEC-007: o seed cria empresas e perfis de demonstração. Só roda com NODE_ENV explícito development ou test.
if (!['development', 'test'].includes(process.env.NODE_ENV ?? '')) {
  throw new Error('O seed só roda com NODE_ENV=development ou NODE_ENV=test (explícito). Em produção use: npm run bootstrap:upp');
}

const cliente = new pg.Client({ connectionString: exigir('DATABASE_URL_DONO') });
await cliente.connect();
const inseridos = {};
let contaUppId = null;
async function inserir(tabela, sql, valores) {
  const r = await cliente.query(sql, valores);
  inseridos[tabela] = (inseridos[tabela] ?? 0) + (r.rowCount ?? 0);
}

try {
  await cliente.query('BEGIN');

  for (const t of TENANTS) {
    // A conta Upp não tem id fixo: o banco gera, e o índice único `tenants_um_master` impede uma segunda.
    if (t.master) {
      inseridos.tenants = (inseridos.tenants ?? 0) + await criarContaUpp(cliente, { nome: t.nome, company: t.slug, setor: t.setor, produtos: t.produtos });
      continue;
    }
    await inserir('tenants', `
      INSERT INTO tenants (id, company, nome, master, ativo, acesso_habilitado, produtos, atualizado_em)
      VALUES ($1, $2, $3, $4, true, true, $5, now()) ON CONFLICT DO NOTHING`,
      [idDoTenant(t.chave), t.slug, t.nome, t.master, t.produtos]);
    // Rascunho dos dados da empresa (DEV-364): setor, diferenciais e público-alvo vivem só aqui desde o EMP-4 (produtos fica em tenants até a E3).
    inseridos.empresa_rascunhos = (inseridos.empresa_rascunhos ?? 0) + await criarRascunhoEmpresa(cliente, idDoTenant(t.chave), { setor: t.setor, diferenciais: t.diferenciais, publicoAlvo: t.publicoAlvo });
  }
  for (const e of EQUIPES) {
    await inserir('equipes', `
      INSERT INTO equipes (id, tenant_id, nome, uppchannel_id, ativa) VALUES ($1, $2, $3, $4, true) ON CONFLICT DO NOTHING`,
      [idFixo(`equipe:${e.chave}`), idDoTenant(e.tenant), e.nome, e.uppchannelId]);
  }
  // Habilidades (catálogo completo) e configurações padrão: mesma rotina do bootstrap de produção.
  const base = await aplicarCatalogoBase(cliente);
  for (const [tabela, n] of Object.entries(base)) inseridos[tabela] = (inseridos[tabela] ?? 0) + n;

  // O provedor "Demonstração" só existe em modo demonstração; o OpenAI nasce sem credencial.
  const provedores = [PROVEDOR_OPENAI, ...(demonstracao ? [PROVEDOR_DEMONSTRACAO] : [])];
  for (const p of provedores) {
    await inserir('providers', `
      INSERT INTO providers (id, nome, tipo, ativo, modelos, faixas, url_precos, atualizado_em)
      VALUES ($1, $2, $3, true, $4::jsonb, $5::jsonb, $6, now())
      -- Banco semeado antes da migração 0006: só completa a tabela de faixas (e os modelos dela) enquanto a Upp não tiver feito a sua.
      ON CONFLICT (id) DO UPDATE SET faixas = EXCLUDED.faixas, modelos = EXCLUDED.modelos, atualizado_em = now() WHERE providers.faixas IS NULL`,
      [idFixo(`provedor:${p.chave}`), p.nome, p.tipo, JSON.stringify(p.modelos), JSON.stringify(p.faixas), p.urlPrecos]);
  }
  const padrao = demonstracao
    ? { provedorId: idFixo('provedor:demonstracao'), modelo: 'demo', esforco: null }
    : { provedorId: idFixo('provedor:openai'), modelo: 'gpt-5-mini', esforco: 'medium' };
  const economico = demonstracao ? { modelo: 'demo-economico', esforco: null } : { modelo: 'gpt-5-mini', esforco: 'low' };
  inseridos.agent_profiles = (inseridos.agent_profiles ?? 0) + await inserirPerfis(cliente, perfis({ ...padrao, economico }), { todasEmpresas: true });
  await corrigirIaDoGestorDeRelatorios(cliente);
  // Banco semeado antes da Frente F: SDR e Recepcionista / Triagem passam para a faixa Econômica só se ainda estiverem no padrão antigo do seed.
  for (const chave of FAIXA_ECONOMICA_NO_CATALOGO) {
    const r = await cliente.query(
      `UPDATE agent_profiles SET padroes = jsonb_set(padroes, '{ia}', (padroes->'ia') || $2::jsonb), atualizado_em = now()
        WHERE id = $1 AND padroes->'ia'->>'modelo' = $3 AND (padroes->'ia'->>'esforco') IS NOT DISTINCT FROM $4`,
      [idFixo(`perfil:${chave}`), JSON.stringify({ modelo: economico.modelo, esforco: economico.esforco }), padrao.modelo, padrao.esforco],
    );
    inseridos.agent_profiles = (inseridos.agent_profiles ?? 0) + (r.rowCount ?? 0);
  }

  // Papel MASTER (ADR sessao-administrativa-e-papel-master): concessões FICTÍCIAS encadeadas e o sinal de ambiente.
  // O sinal só vira true com NODE_ENV development/test E WEB_URL e bancos em loopback (mesma regra do MODO_DEMONSTRACAO); fora disso fica false
  // e nenhuma concessão fictícia é criada. Nenhuma pessoa real é criada pelo seed.
  const aceitaFicticios = aceitaPessoasFicticias();
  await definirSinalPessoasFicticias(cliente, aceitaFicticios);
  if (aceitaFicticios) inseridos.upp_role_grants = await concederMastersFicticios(cliente);

  contaUppId = await idDaContaUpp(cliente);
  if (!contaUppId) throw new Error('A conta Upp não foi criada.');

  await cliente.query('COMMIT');
} catch (erro) {
  await cliente.query('ROLLBACK');
  throw erro;
} finally {
  await cliente.end();
}

console.log('Seed aplicado (linhas novas por tabela):', JSON.stringify(inseridos));

// Não há login nem entrada sem assinatura: toda entrada é por link assinado, gerado aqui mesmo com os segredos do .env.
// O id da conta (uuid) não é segredo. O da conta Upp é gerado pelo banco e muda a cada banco novo.
console.log('Contas (gere o link de entrada com "npm run link:gerar -- <id>"):');
console.log(`  Upp: ${contaUppId} (ou "npm run link:gerar -- upp"; exige --pessoa-id, em desenvolvimento use demo-upp)`);
for (const t of TENANTS.filter((x) => !x.master)) console.log(`  ${t.nome}: ${idDoTenant(t.chave)}`);
