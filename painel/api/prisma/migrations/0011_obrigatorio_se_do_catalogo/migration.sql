-- 0011: "obrigatório se" no catálogo do servidor (Frente T, PR T2, 21/12/2026; G13, opção (a) do Ruda). Só dados, sem mudança de esquema.
--
-- Por quê: a esteira por agente tem itens que só são obrigatórios quando uma resposta ou o objetivo escolhido pedem. O catálogo agora guarda uma
-- condição simples (`obrigatorioSe` no card e na pergunta, `exige` no objetivo). O servidor tem os perfis como a 0008, a 0009 e a 0010 gravaram.
--
-- Altera SÓ estes itens, e só quando estão exatamente como a 0008 gravou (a Upp não editou). Se a Upp editou o item, ele fica como está:
--   1. Financeiro, card "Regras de juros, multa e parcelamento": obrigatório se "Pode informar as regras de juros, multa e parcelamento?" = Sim.
--   2. Customer Success, card "Implantação": obrigatório se "Seus clientes passam por uma implantação depois de contratar?" = Sim.
--   3. Gestor de Relatórios, card "Equipes e o que cada uma atende": deixa de ser obrigatório sempre e passa a ser obrigatório se o objetivo é
--      "Relatório do atendimento da equipe" ou "Os dois relatórios"; "Base de conhecimento" sai dos obrigatórios do perfil (no relatório dos
--      agentes não há card obrigatório e a base deixa de ser exigida, GR-4). Os dois ajustes andam juntos: se o card foi editado, nenhum é feito.
--   4. SDR, objetivos "Qualificar e passar para vendas" e "Qualificar e registrar no CRM": o site da empresa é obrigatório se a resposta a
--      "E quem é de fora da área que vocês atendem?" é "Indicar o site ou a loja online"; no objetivo do CRM, a habilidade "Criar card no CRM"
--      também é exigida. Só se a pergunta ainda tem as opções da esteira (já com id, depois da 0010).
-- Não toca os agentes, `agent_versions`, `test_snapshots` nem `draft_revisions`. Agente já publicado não muda: a pendência nova só aparece
-- na próxima publicação. Rodar de novo não muda nada: depois da primeira vez os itens já não são os que a 0008 gravou.

-- Troca o card `antes` por `depois` no perfil. Devolve true se trocou. A comparação é por igualdade: `@>` diria que o card com um item a mais
-- (uma orientação que a Upp acrescentou) ainda é o da 0008.
CREATE OR REPLACE FUNCTION pg_temp.card_0011(perfil uuid, antes jsonb, depois jsonb) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  atuais jsonb;
BEGIN
  SELECT cards_base INTO atuais FROM public.agent_profiles WHERE id = perfil FOR UPDATE;
  IF NOT FOUND OR atuais IS NULL OR jsonb_typeof(atuais) <> 'array'
     OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(atuais) AS e(c) WHERE e.c = antes) THEN
    RETURN false;
  END IF;
  UPDATE public.agent_profiles
     SET cards_base = (SELECT jsonb_agg(CASE WHEN e.c = antes THEN depois ELSE e.c END ORDER BY e.n) FROM jsonb_array_elements(atuais) WITH ORDINALITY AS e(c, n)),
         atualizado_em = now()
   WHERE id = perfil;
  RETURN true;
END;
$$;

-- Põe `exige` no objetivo `objetivo` do perfil, só se o objetivo ainda não tem `exige` e a pergunta `fora-da-area` tem a opção "Indicar o site".
CREATE OR REPLACE FUNCTION pg_temp.exige_0011(perfil uuid, objetivo text, exige jsonb) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  atuais jsonb;
  alvo jsonb;
BEGIN
  SELECT objetivos INTO atuais FROM public.agent_profiles WHERE id = perfil FOR UPDATE;
  IF NOT FOUND OR atuais IS NULL OR jsonb_typeof(atuais) <> 'array' THEN
    RETURN false;
  END IF;
  SELECT e.o INTO alvo FROM jsonb_array_elements(atuais) AS e(o) WHERE jsonb_typeof(e.o) = 'object' AND e.o ->> 'id' = objetivo LIMIT 1;
  IF alvo IS NULL OR alvo ? 'exige' OR jsonb_typeof(alvo -> 'perguntas') IS DISTINCT FROM 'array'
     OR NOT (alvo -> 'perguntas') @> '[{"id":"fora-da-area","tipo":"escolha","opcoes":[{"id":"op-2","texto":"Indicar o site ou a loja online"}]}]'::jsonb THEN
    RETURN false;
  END IF;
  UPDATE public.agent_profiles
     SET objetivos = (SELECT jsonb_agg(CASE WHEN jsonb_typeof(e.o) = 'object' AND e.o ->> 'id' = objetivo THEN e.o || jsonb_build_object('exige', exige) ELSE e.o END ORDER BY e.n)
                        FROM jsonb_array_elements(atuais) WITH ORDINALITY AS e(o, n)),
         atualizado_em = now()
   WHERE id = perfil;
  RETURN true;
END;
$$;

-- 1. Financeiro (catalogo-financeiro)
SELECT pg_temp.card_0011(
  '5ed68bcb-64fd-54d4-ac50-94915e7fed8e',
  $j${"id":"cobranca-negociacao","titulo":"Regras de juros, multa e parcelamento","paraQueServe":"O texto exato que o agente pode repetir ao cliente.","exemplo":"Após o vencimento, multa de 2% e juros de 1% ao mês.","orientacoes":["As regras, como devem ser ditas","O que é sempre decisão da equipe"],"obrigatorio":false}$j$::jsonb,
  $j${"id":"cobranca-negociacao","titulo":"Regras de juros, multa e parcelamento","paraQueServe":"O texto exato que o agente pode repetir ao cliente.","exemplo":"Após o vencimento, multa de 2% e juros de 1% ao mês.","orientacoes":["As regras, como devem ser ditas","O que é sempre decisão da equipe"],"obrigatorio":false,"obrigatorioSe":{"pergunta":"juros-parcelamento","resposta":true}}$j$::jsonb);

-- 2. Customer Success (catalogo-customer-success)
SELECT pg_temp.card_0011(
  '6efb051f-9d52-5ad7-b923-16d8887753c1',
  $j${"id":"implantacao","titulo":"Implantação","paraQueServe":"Os primeiros passos depois de contratar.","exemplo":"Pedir os acessos necessários, sem pedir senha.","orientacoes":["Etapas","O que o cliente precisa enviar (nunca senha)","O que é do cliente e o que é da empresa","Como saber que terminou"],"obrigatorio":false}$j$::jsonb,
  $j${"id":"implantacao","titulo":"Implantação","paraQueServe":"Os primeiros passos depois de contratar.","exemplo":"Pedir os acessos necessários, sem pedir senha.","orientacoes":["Etapas","O que o cliente precisa enviar (nunca senha)","O que é do cliente e o que é da empresa","Como saber que terminou"],"obrigatorio":false,"obrigatorioSe":{"pergunta":"tem-implantacao","resposta":true}}$j$::jsonb);

-- 3. Gestor de Relatórios (catalogo-gestor-relatorios): o card e a base andam juntos (o card primeiro; só se ele trocou, a base sai).
CREATE OR REPLACE FUNCTION pg_temp.gestor_relatorios_0011() RETURNS boolean LANGUAGE plpgsql AS $gr$
BEGIN
  IF NOT pg_temp.card_0011(
    '721c7a30-fac1-5c70-a642-43d80b00cc8c',
    $j${"id":"equipes-responsaveis","titulo":"Equipes e o que cada uma atende","paraQueServe":"Para ele explicar os números de cada equipe.","exemplo":"Comercial: pedidos de orçamento; responsável: coordenação de vendas.","orientacoes":["Equipe","O que atende","Cargo responsável (o cargo, não o nome da pessoa)"],"obrigatorio":true}$j$::jsonb,
    $j${"id":"equipes-responsaveis","titulo":"Equipes e o que cada uma atende","paraQueServe":"Para ele explicar os números de cada equipe.","exemplo":"Comercial: pedidos de orçamento; responsável: coordenação de vendas.","orientacoes":["Equipe","O que atende","Cargo responsável (o cargo, não o nome da pessoa)"],"obrigatorio":false,"obrigatorioSe":{"objetivos":["relatorio-atendimento","relatorio-completo"]}}$j$::jsonb) THEN
    RETURN false;
  END IF;
  UPDATE public.agent_profiles
     SET obrigatorios = '["identidade.nome","identidade.saudacao","horarios.faixas","objetivo.id"]'::jsonb, atualizado_em = now()
   WHERE id = '721c7a30-fac1-5c70-a642-43d80b00cc8c'
     AND obrigatorios = '["identidade.nome","identidade.saudacao","horarios.faixas","conhecimento.bases","objetivo.id"]'::jsonb;
  RETURN true;
END;
$gr$;
SELECT pg_temp.gestor_relatorios_0011();

-- 4. SDR (catalogo-sdr)
SELECT pg_temp.exige_0011('a0a6893c-e7c8-59fe-a1d8-e22f6e4ffb2b', 'qualificar',
  '[{"campo":"empresa.site","se":{"pergunta":"fora-da-area","resposta":"op-2"}}]'::jsonb);
SELECT pg_temp.exige_0011('a0a6893c-e7c8-59fe-a1d8-e22f6e4ffb2b', 'registrar-crm',
  '[{"campo":"empresa.site","se":{"pergunta":"fora-da-area","resposta":"op-2"}},{"campo":"habilidade:criar_card_crm"}]'::jsonb);
