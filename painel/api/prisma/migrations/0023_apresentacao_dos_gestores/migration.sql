-- 0023: saudação e encerramento padrão dos dois Gestores (DEV-364, E4.2; textos aprovados pelo João em 22/12/2026, 00h04). Só dados.
--
-- Por quê: o Gestor de Atendimento e o Gestor de Relatórios conversam com o gestor da empresa, não com o cliente final, e nasciam com a saudação e o
-- encerramento de quem atende cliente.
--
-- Cada campo troca SÓ se ainda for exatamente o texto padrão de hoje: o que a Upp editou em "Valores padrão" fica como está, campo a campo.
-- Não toca os agentes já criados, as versões nem os rascunhos: vale para o agente criado daqui em diante.
-- Rodar de novo não muda nada. Em banco novo a migração roda antes do seed e não acha o que trocar; o seed insere os perfis já com estes textos.

CREATE OR REPLACE FUNCTION pg_temp.padrao_0023(perfil uuid, campo text, antigo text, novo text) RETURNS void LANGUAGE sql AS $$
  UPDATE public.agent_profiles
     SET padroes = jsonb_set(padroes, ARRAY['identidade', campo], to_jsonb(novo)), atualizado_em = now()
   WHERE id = perfil AND padroes->'identidade'->>campo = antigo;
$$;

-- Gestor de Atendimento
SELECT pg_temp.padrao_0023('c2d93413-8f27-50e7-bf08-902a06a1669b', 'saudacao', 'Olá. Sou {{nome}}, da {{empresa}}. Em que posso ajudar?', 'Olá! Eu sou {{nome}}. O que você quer ver sobre o atendimento?');
SELECT pg_temp.padrao_0023('c2d93413-8f27-50e7-bf08-902a06a1669b', 'encerramento', 'A {{empresa}} agradece o contato. Até logo.', '');

-- Gestor de Relatórios
SELECT pg_temp.padrao_0023('721c7a30-fac1-5c70-a642-43d80b00cc8c', 'saudacao', 'Olá! Eu sou {{nome}}, da {{empresa}}. Será um prazer atender você. Como posso ajudar?', 'Olá! Eu sou {{nome}}. O que você quer ver sobre o atendimento?');
SELECT pg_temp.padrao_0023('721c7a30-fac1-5c70-a642-43d80b00cc8c', 'encerramento', 'Foi um prazer ajudar você. A {{empresa}} agradece o contato. Até logo!', '');
