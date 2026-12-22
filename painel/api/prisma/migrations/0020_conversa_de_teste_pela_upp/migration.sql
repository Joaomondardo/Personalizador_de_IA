-- 0020: conversa de teste do agente aberta pela equipe Upp (DEV-361, entrega 6; P9 respondida pelo João em 21/12/2026).
--
-- A Upp tem cota própria de 200 mensagens por dia em cada empresa e não gasta a do cliente. A cota é contada nas mensagens de teste, então a
-- conversa precisa dizer de que lado é. Só a equipe, nunca a pessoa: o nome de quem testou fica no registro (`audit_logs`).
-- Só acrescenta uma coluna com valor fixo (não reescreve a tabela). As conversas que já existem são todas do cliente. A API anterior continua
-- gravando sem a coluna. Teste: migracao-0020.integracao.spec.ts.
ALTER TABLE public.test_sessions ADD COLUMN da_upp boolean NOT NULL DEFAULT false;
