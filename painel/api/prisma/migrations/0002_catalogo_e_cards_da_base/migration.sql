-- 0002: catálogo de modelos (E1) e cards da base (E3). Leva para uma migração própria o que os PRs #4, #7, #9 e #10 tinham posto
-- na 0001_inicial, que já estava aplicada no servidor (v2 em produção desde 18/12, a partir de 794fc5c).
-- Resultado: esquema igual ao de um banco novo da main.

-- TYPE: public.SituacaoCatalogo
CREATE TYPE public."SituacaoCatalogo" AS ENUM (
    'RASCUNHO',
    'PUBLICADO'
);

-- agent_profiles: situação no catálogo, objetivos, campos obrigatórios e cards da base.
ALTER TABLE public.agent_profiles
    ADD COLUMN situacao_catalogo public."SituacaoCatalogo" DEFAULT 'RASCUNHO'::public."SituacaoCatalogo" NOT NULL,
    ADD COLUMN objetivos jsonb DEFAULT '[]'::jsonb NOT NULL,
    ADD COLUMN obrigatorios jsonb DEFAULT '[]'::jsonb NOT NULL,
    ADD COLUMN cards_base jsonb DEFAULT '[]'::jsonb NOT NULL;

-- Os 2 perfis padrão que o bootstrap de 794fc5c gravou (ids fixos de idFixo('perfil:atendimento-geral') e idFixo('perfil:pre-vendas'),
-- painel/api/scripts/lib/seed-dados.mjs) recebem os valores que o bootstrap da main grava numa instalação nova; o bootstrap usa
-- ON CONFLICT DO NOTHING e não os atualiza. No seed: situacaoCatalogo PUBLICADO; objetivos e cardsBase vazios (já é o padrão);
-- obrigatorios = OBRIGATORIOS_FIXOS. Só onde a coluna ainda está no padrão vazio e só em perfil que a Upp nunca editou
-- (atualizado_em = criado_em: o bootstrap grava os dois iguais e toda edição pela API muda atualizado_em).
UPDATE public.agent_profiles
   SET situacao_catalogo = 'PUBLICADO'::public."SituacaoCatalogo"
 WHERE id IN ('79f36b2a-1698-5617-b2fb-e5468b4933da', '71ed4449-8d1a-5950-bdb9-d2cd60758ff6')
   AND atualizado_em = criado_em
   AND situacao_catalogo = 'RASCUNHO'::public."SituacaoCatalogo";
UPDATE public.agent_profiles
   SET obrigatorios = '["identidade.nome", "identidade.saudacao", "horarios.faixas"]'::jsonb
 WHERE id IN ('79f36b2a-1698-5617-b2fb-e5468b4933da', '71ed4449-8d1a-5950-bdb9-d2cd60758ff6')
   AND atualizado_em = criado_em
   AND obrigatorios = '[]'::jsonb;

-- knowledge_items: card da base que o item preenche.
ALTER TABLE public.knowledge_items ADD COLUMN card_id text;

-- tenants: o limite de agentes por conta saiu (controle de acesso por conta, E1). Nenhum código lê a coluna.
ALTER TABLE public.tenants DROP COLUMN limite_agentes;
