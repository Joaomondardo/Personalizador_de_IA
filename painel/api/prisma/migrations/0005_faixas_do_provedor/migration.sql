-- 0005: tabela de faixas do Modelo de IA (Frente F, G5 do Ruda): Econômica, Equilibrada e Avançada.
-- Só acrescenta uma coluna opcional em `providers` (NULL = o provedor não tem faixas, e a conta cliente não vê a escolha por faixa).
-- Formato: { economica: { modelo, esforco }, equilibrada: { modelo, esforco }, avancada: { modelo, esforco } } (esforco: low | medium | high | null).
-- A Upp altera a tabela na tela do provedor, sem deploy. Nenhum agente é alterado: a faixa de um agente sai do modelo + raciocínio que ele já usa.
ALTER TABLE public.providers ADD COLUMN faixas jsonb;

-- Valores iniciais (decisão do João, 20/12) SÓ para provedor global da Upp que já tenha os dois modelos cadastrados; o resto fica para a Upp.
UPDATE public.providers
   SET faixas = '{"economica":{"modelo":"gpt-6-luna","esforco":"low"},"equilibrada":{"modelo":"gpt-6-luna","esforco":"medium"},"avancada":{"modelo":"gpt-6.2-sol","esforco":"medium"}}'::jsonb
 WHERE tipo = 'openai'
   AND tenant_id IS NULL
   AND faixas IS NULL
   AND modelos @> '[{"id":"gpt-6-luna"}]'::jsonb
   AND modelos @> '[{"id":"gpt-6.2-sol"}]'::jsonb;
