-- 0022: exemplos dos objetivos do catálogo (DEV-364, "Quem é o agente"; textos aprovados pelo João em 21/12/2026, 23h53). Só dados.
--
-- Por quê: a etapa do objetivo já mostra a lista "Exemplos:", mas nenhum modelo do catálogo tinha exemplos.
--
-- Cada objetivo abaixo ganha 2 exemplos SÓ se ainda não tem nenhum: o que a Upp já escreveu na aba Catálogo fica como está. Objetivo que a Upp
-- tirou do catálogo não volta. A ordem dos objetivos e o resto de cada um (título, descrição, perguntas, exigências) não mudam.
-- Ficam sem exemplos, de propósito, o Gestor de Atendimento e os relatórios da equipe: esperam a coleta dos números do atendimento.
-- Não toca os agentes, `agent_versions`, `test_snapshots` nem `draft_revisions`: os exemplos são ajuda de tela, não entram no prompt nem no hash,
-- então nenhum agente publicado passa a mostrar "Publique de novo".
-- Rodar de novo não muda nada. Em banco novo a migração roda antes do seed e não acha o que trocar; o seed insere os perfis já com os exemplos.

CREATE OR REPLACE FUNCTION pg_temp.exemplos_0022(perfil uuid, objetivo text, novos jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.agent_profiles p
     SET objetivos = (
           SELECT jsonb_agg(CASE WHEN o.valor->>'id' = objetivo THEN o.valor || jsonb_build_object('exemplos', novos) ELSE o.valor END ORDER BY o.ordem)
             FROM jsonb_array_elements(p.objetivos) WITH ORDINALITY AS o(valor, ordem)),
         atualizado_em = now()
   WHERE p.id = perfil
     AND jsonb_typeof(p.objetivos) = 'array'
     AND EXISTS (SELECT 1 FROM jsonb_array_elements(p.objetivos) AS e(valor)
                  WHERE e.valor->>'id' = objetivo AND coalesce(e.valor->'exemplos', '[]'::jsonb) IN ('[]'::jsonb, 'null'::jsonb));
END;
$$;

-- SDR: qualificar
SELECT pg_temp.exemplos_0022(
  'a0a6893c-e7c8-59fe-a1d8-e22f6e4ffb2b',
  'qualificar',
  '["Descobrir o que a pessoa procura e para quando precisa.", "Passar o interessado para vendas com um resumo da conversa."]'::jsonb
);

-- SDR: registrar-crm
SELECT pg_temp.exemplos_0022(
  'a0a6893c-e7c8-59fe-a1d8-e22f6e4ffb2b',
  'registrar-crm',
  '["Registrar no CRM o interesse e o prazo da pessoa.", "Encaminhar para vendas com o card já criado."]'::jsonb
);

-- Vendedor: vender
SELECT pg_temp.exemplos_0022(
  '172ee42e-af7e-53b3-8f86-f1bab9bccb9f',
  'vender',
  '["Entender a necessidade antes de indicar um produto.", "Explicar as condições oficiais e o próximo passo da compra."]'::jsonb
);

-- Recepcionista / Triagem: triagem
SELECT pg_temp.exemplos_0022(
  '36527bc9-d9bb-5d4b-b767-c66bc7107ca3',
  'triagem',
  '["Pedido de segunda via de boleto: encaminhar para o financeiro.", "Problema com um produto comprado: encaminhar para o suporte."]'::jsonb
);

-- Financeiro: segunda-via
SELECT pg_temp.exemplos_0022(
  '5ed68bcb-64fd-54d4-ac50-94915e7fed8e',
  'segunda-via',
  '["Reunir os dados de quem pede a segunda via do boleto e passar para a equipe.", "Receber um comprovante e encaminhar para conferência."]'::jsonb
);

-- Suporte: resolver
SELECT pg_temp.exemplos_0022(
  'c93b8b9a-73ae-57e9-a35b-5d1210039ad9',
  'resolver',
  '["Orientar passo a passo um cliente que não consegue acessar o sistema.", "Chamar um técnico quando os passos não resolverem."]'::jsonb
);

-- Customer Success: acompanhar
SELECT pg_temp.exemplos_0022(
  '6efb051f-9d52-5ad7-b923-16d8887753c1',
  'acompanhar',
  '["Tirar dúvidas de um cliente que acabou de contratar.", "Registrar uma sugestão ou reclamação e avisar a equipe."]'::jsonb
);

-- Gestor de Relatórios: relatorio-agentes
SELECT pg_temp.exemplos_0022(
  '721c7a30-fac1-5c70-a642-43d80b00cc8c',
  'relatorio-agentes',
  '["Quantas conversas cada agente atendeu neste mês?", "Qual agente mais transferiu para a equipe?"]'::jsonb
);
