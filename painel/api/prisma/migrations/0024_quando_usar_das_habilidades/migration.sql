-- 0024: "quando usar" de cada habilidade, por agente do catálogo (DEV-364, E4.8 e E4.9, 22/12/2026). Esquema e dados.
--
-- Por quê: ligar uma habilidade não dizia ao agente QUANDO usá-la; o cliente precisava escrever a regra em outra etapa. O texto passa a morar no
-- agente do catálogo, um por habilidade (docs/especificacoes/habilidades-quando-usar.md, textos aprovados pelo João em 22/12/2026, 00h15).
--
-- 1. Esquema: coluna `quando_usar` (jsonb, { chaveDaHabilidade: texto }) em `agent_profiles`. Os grants são da tabela inteira: nada a conceder.
-- 2. Dados: os 21 textos nos 6 modelos, SÓ na habilidade que ainda não tem a chave. O que a Upp escreveu (ou apagou, que fica como texto vazio)
--    não muda.
-- 3. Customer Success: ganha "Criar card" (edição, desligada) se não a tem, e "Anotar no card" sai das ligadas por padrão enquanto "Criar card"
--    não estiver entre elas: o agente só anota em card que ele criou.
-- 4. Gestor de Relatórios: a IA padrão sem provedor, ou com provedor que não existe, passa a ser a do Suporte (se a do Suporte valer).
--
-- Não toca os agentes, as versões nem os rascunhos: agente publicado não muda até ser publicado de novo, e o texto do catálogo fica fora da
-- identidade de comportamento, então ninguém passa a ver "Publique de novo". Rodar de novo não muda nada. Em banco novo a migração roda antes do
-- seed e não acha o que trocar; o seed e o bootstrap trazem o mesmo.

ALTER TABLE public.agent_profiles ADD COLUMN IF NOT EXISTS quando_usar jsonb NOT NULL DEFAULT '{}'::jsonb;

-- No `||` vence o da direita: o texto que já está gravado.
CREATE OR REPLACE FUNCTION pg_temp.quando_usar_0024(perfil uuid, textos jsonb) RETURNS void LANGUAGE sql AS $$
  UPDATE public.agent_profiles
     SET quando_usar = textos || quando_usar, atualizado_em = now()
   WHERE id = perfil AND textos || quando_usar <> quando_usar;
$$;

-- SDR
SELECT pg_temp.quando_usar_0024('a0a6893c-e7c8-59fe-a1d8-e22f6e4ffb2b', '{
  "transferir_para_equipe": "Quando a pessoa responder às perguntas de qualificação e quiser seguir, ou quando pedir uma pessoa. Vai para a equipe comercial.",
  "criar_card_crm": "Quando a pessoa mostrar interesse e disser o que procura, antes de transferir.",
  "alterar_card_crm": "Quando a qualificação terminar, para a etapa seguinte.",
  "anotar_card": "Para guardar um resumo: interesse, prazo e respostas da qualificação."
}'::jsonb);

-- Vendedor
SELECT pg_temp.quando_usar_0024('172ee42e-af7e-53b3-8f86-f1bab9bccb9f', '{
  "transferir_para_equipe": "Quando o cliente pedir uma pessoa, quiser uma condição fora da base, ou tratar de pós-venda, entrega ou problema com pedido.",
  "criar_card_crm": "Quando o cliente mostrar interesse real em um produto.",
  "alterar_card_crm": "Quando a conversa avançar, por exemplo ao apresentar a oferta ou enviar o link de compra.",
  "marcar_resultado_card": "Ganho só com a compra confirmada. Perdido só quando o cliente disser que não vai comprar, com o motivo."
}'::jsonb);

-- Recepcionista / Triagem
SELECT pg_temp.quando_usar_0024('36527bc9-d9bb-5d4b-b767-c66bc7107ca3', '{
  "transferir_para_equipe": "Assim que entender o assunto, para o setor responsável. Na dúvida, para o setor que a empresa definiu. Caso urgente ou pedido de falar com uma pessoa vai na hora.",
  "transferir_para_atendente": "Quando o contato pedir uma pessoa pelo nome. Se ela não estiver na lista, transfira para a equipe responsável.",
  "criar_card_crm": "Quando a pessoa pedir orçamento ou proposta, antes de transferir."
}'::jsonb);

-- Financeiro
SELECT pg_temp.quando_usar_0024('5ed68bcb-64fd-54d4-ac50-94915e7fed8e', '{
  "transferir_para_equipe": "Quando precisar de conferência, segunda via, negociação ou decisão, depois de reunir os dados. Vai para a equipe do financeiro.",
  "transferir_para_atendente": "Quando o contato pedir uma pessoa pelo nome. Se ela não estiver na lista, transfira para a equipe responsável.",
  "concluir_atendimento": "Quando a dúvida estiver respondida, nada depender da equipe e o contato confirmar que não precisa de mais nada."
}'::jsonb);

-- Suporte
SELECT pg_temp.quando_usar_0024('c93b8b9a-73ae-57e9-a35b-5d1210039ad9', '{
  "transferir_para_equipe": "Quando os passos da base não resolverem, quando depender de um técnico ou quando a pessoa pedir.",
  "transferir_para_atendente": "Quando o contato pedir uma pessoa pelo nome. Se ela não estiver na lista, transfira para a equipe responsável.",
  "concluir_atendimento": "Quando o contato confirmar que o problema foi resolvido."
}'::jsonb);

-- Customer Success
SELECT pg_temp.quando_usar_0024('6efb051f-9d52-5ad7-b923-16d8887753c1', '{
  "transferir_para_equipe": "Quando houver reclamação, risco de cancelamento, conflito ou pedido de falar com uma pessoa.",
  "concluir_atendimento": "Quando o assunto estiver resolvido e o contato confirmar que não precisa de mais nada.",
  "criar_card_crm": "Quando houver opinião, reclamação ou pendência para a equipe acompanhar.",
  "anotar_card": "Para completar o card criado na conversa com novas informações."
}'::jsonb);

-- Customer Success: "Criar card" entra desligada; "Anotar" sai das ligadas por padrão.
UPDATE public.agent_profiles
   SET habilidades = habilidades || '{"criar_card_crm": "edicao"}'::jsonb, atualizado_em = now()
 WHERE id = '6efb051f-9d52-5ad7-b923-16d8887753c1' AND NOT habilidades ? 'criar_card_crm';
UPDATE public.agent_profiles
   SET padroes = jsonb_set(padroes, '{habilidades,ativas}', (padroes->'habilidades'->'ativas') - 'anotar_card'), atualizado_em = now()
 WHERE id = '6efb051f-9d52-5ad7-b923-16d8887753c1'
   AND padroes->'habilidades'->'ativas' ? 'anotar_card' AND NOT padroes->'habilidades'->'ativas' ? 'criar_card_crm';

-- Gestor de Relatórios: a IA padrão do Suporte, quando a dele não aponta para um provedor que existe (mesma regra em
-- `corrigirIaDoGestorDeRelatorios`, scripts/lib/catalogo-base.mjs).
UPDATE public.agent_profiles r
   SET padroes = jsonb_set(r.padroes, '{ia}', s.padroes->'ia'), atualizado_em = now()
  FROM public.agent_profiles s
 WHERE r.id = '721c7a30-fac1-5c70-a642-43d80b00cc8c' AND s.id = 'c93b8b9a-73ae-57e9-a35b-5d1210039ad9'
   AND NOT EXISTS (SELECT 1 FROM public.providers p WHERE p.id::text = r.padroes->'ia'->>'provedorId')
   AND EXISTS (SELECT 1 FROM public.providers p WHERE p.id::text = s.padroes->'ia'->>'provedorId');
