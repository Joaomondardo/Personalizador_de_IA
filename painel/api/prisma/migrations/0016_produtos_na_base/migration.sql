-- 0016: onde ficam os produtos e serviços de cada empresa (DEV-363, docs/especificacoes/dev-363-produtos-na-base.md, seção 5.3).
--
-- Só cria a tabela, vazia: empresa sem linha continua como hoje (o texto do cadastro nas instruções). Não migra dado, não altera tabela
-- existente e não retira chave estrangeira. Quem grava é a API, nas ações da Upp (copiar, cortar, reverter e descartar).
CREATE TABLE public.produtos_na_base (
  tenant_id uuid NOT NULL,
  estado text NOT NULL,
  base_id uuid NOT NULL,
  item_logico_id uuid NOT NULL,
  revisao_id uuid NOT NULL,
  hash_origem text NOT NULL,
  copiado_em timestamp with time zone,
  cortado_em timestamp with time zone,
  revertido_em timestamp with time zone,
  descartado_em timestamp with time zone,
  atualizado_por_id uuid,
  atualizado_por_nome text,
  revisao integer DEFAULT 0 NOT NULL,
  CONSTRAINT produtos_na_base_pkey PRIMARY KEY (tenant_id),
  CONSTRAINT produtos_na_base_estado_check CHECK (estado IN ('COPIADO', 'CORTADO', 'DESCARTADO')),
  CONSTRAINT produtos_na_base_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT produtos_na_base_base_id_fkey FOREIGN KEY (base_id) REFERENCES public.knowledge_bases(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT produtos_na_base_revisao_id_fkey FOREIGN KEY (revisao_id) REFERENCES public.knowledge_revisions(id) ON UPDATE CASCADE ON DELETE RESTRICT
);

ALTER TABLE public.produtos_na_base ENABLE ROW LEVEL SECURITY;

CREATE POLICY painel_tenant ON public.produtos_na_base TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

GRANT SELECT,INSERT,UPDATE ON TABLE public.produtos_na_base TO painel_app;
