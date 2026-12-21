-- 0019: "Testar base" feito pela equipe Upp (DEV-361, entrega 6; P11 respondida pelo João em 21/12/2026).
--
-- A Upp tem cota própria de 100 perguntas por dia em cada empresa e não gasta a do cliente. A cota é contada nas linhas de consumo, então a
-- linha precisa dizer quem perguntou. Só a equipe, nunca a pessoa: o nome de quem testou fica no registro (`audit_logs`).
-- Só acrescenta uma coluna com valor fixo (não reescreve a tabela). O consumo que já existe é todo do cliente. A API anterior continua gravando
-- sem a coluna. Teste: migracao-0019.integracao.spec.ts.
ALTER TABLE public.token_audits ADD COLUMN da_upp boolean NOT NULL DEFAULT false;
