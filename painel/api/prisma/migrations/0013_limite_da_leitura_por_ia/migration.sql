-- 0013: limite diário da leitura de imagem e PDF escaneado por IA, por empresa (decisão do João, 21/12/2026).
--
-- Por quê: a leitura passa a usar a chave da Upp quando a empresa não tem a própria, então cada empresa precisa de um teto.
--
-- 1. `tenants.limite_paginas_visao`: páginas por dia. 100 para quem já existe e para quem entrar; zero desliga a leitura.
-- 2. `vision_usages.paginas`: páginas lidas. Vazio nas linhas anteriores (não se sabe quantas eram).
-- 3. `vision_daily_pages`: páginas reservadas por empresa e dia de Brasília. Uma linha por dia, atualizada antes de cada chamada numa só
--    instrução condicional: é o que impede duas leituras simultâneas de passarem do limite. Só números, sem conteúdo nem dado pessoal.
--
-- Não depende da 0010, da 0011 nem da 0012.

-- `vision_usages` primeiro: gravar um consumo trava ela e depois `tenants` (chave estrangeira). Na ordem inversa, a migração e a API no ar
-- poderiam travar uma à outra.
ALTER TABLE public.vision_usages
  ADD COLUMN paginas integer,
  ADD CONSTRAINT vision_usages_paginas_check CHECK (paginas >= 1);

ALTER TABLE public.tenants
  ADD COLUMN limite_paginas_visao integer NOT NULL DEFAULT 100,
  ADD CONSTRAINT tenants_limite_paginas_visao_check CHECK (limite_paginas_visao >= 0);

CREATE TABLE public.vision_daily_pages (
  tenant_id uuid NOT NULL,
  dia date NOT NULL,
  paginas integer NOT NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vision_daily_pages_pkey PRIMARY KEY (tenant_id, dia),
  CONSTRAINT vision_daily_pages_paginas_check CHECK (paginas >= 0),
  CONSTRAINT vision_daily_pages_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT
);

ALTER TABLE public.vision_daily_pages ENABLE ROW LEVEL SECURITY;
CREATE POLICY painel_tenant ON public.vision_daily_pages TO painel_app
  USING (public.app_escopo() = 'global' OR tenant_id = public.app_tenant())
  WITH CHECK (public.app_escopo() = 'global' OR tenant_id = public.app_tenant());
GRANT SELECT, INSERT, UPDATE ON TABLE public.vision_daily_pages TO painel_app;
