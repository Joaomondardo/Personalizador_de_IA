-- 0017: cartão e selos do catálogo (Frente D, PR D5, item I1, 21/12/2026). Esquema e dados.
--
-- Por quê: a esteira por agente (esteira-por-agente.md, seção 3) dá a cada agente um "Cartão" (a descrição que o cliente lê ao escolher o
-- modelo) e "Selos" (uma ou duas frases curtas do que o agente faz e do que não faz). O perfil não tinha onde guardar os selos.
--
-- 1. Esquema: coluna `selos` (jsonb, lista de textos, padrão lista vazia) em `agent_profiles`. Os grants são da tabela inteira: nada a conceder.
-- 2. Dados: nos 8 modelos publicados do catálogo (o SDR consultivo, que sai do catálogo, e os perfis de demonstração ficam como estão):
--    a. A descrição passa a ser o Cartão da esteira, SÓ se ainda for exatamente a que a 0008 gravou. Se a Upp editou a descrição, ela fica como
--       está (mesma regra da 0009 e da 0011).
--    b. Os selos da esteira entram SÓ se o perfil ainda não tem selos (a coluna acabou de nascer, então nenhum perfil existente tem).
-- Não toca os agentes, `agent_versions`, `test_snapshots` nem `draft_revisions`: o Cartão e os selos são texto para o cliente escolher o modelo,
-- não entram no prompt nem na identidade de comportamento, então nenhum agente publicado passa a mostrar "Publique de novo".
-- Rodar de novo não muda nada: depois da primeira vez a descrição já não é a da 0008 e os selos já não são a lista vazia.
-- Em banco novo a migração roda antes do seed e não acha o que trocar; o seed insere os perfis já com o Cartão e os selos.

ALTER TABLE public.agent_profiles ADD COLUMN IF NOT EXISTS selos jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION pg_temp.cartao_0017(perfil uuid, antes text, depois text, selos_novos jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.agent_profiles SET descricao = depois, atualizado_em = now() WHERE id = perfil AND descricao = antes;
  UPDATE public.agent_profiles SET selos = selos_novos, atualizado_em = now() WHERE id = perfil AND selos = '[]'::jsonb;
END;
$$;

-- Financeiro
SELECT pg_temp.cartao_0017(
  '5ed68bcb-64fd-54d4-ac50-94915e7fed8e',
  'Atende dúvidas financeiras: segunda via, títulos, comprovantes e notas. Encaminha à equipe o que precisa de decisão humana.',
  'Atende dúvidas de boleto, nota fiscal e comprovante, confirma quem é a pessoa antes de falar de valores e passa para a sua equipe o que precisa de decisão.',
  '["Não negocia"]'::jsonb
);

-- SDR
SELECT pg_temp.cartao_0017(
  'a0a6893c-e7c8-59fe-a1d8-e22f6e4ffb2b',
  'Recebe interessados, entende o interesse e a região, faz uma qualificação mínima e encaminha à equipe comercial certa.',
  'Recebe quem chega interessado, faz as primeiras perguntas e passa para o seu time de vendas.',
  '["Não fecha venda"]'::jsonb
);

-- Recepcionista / Triagem
SELECT pg_temp.cartao_0017(
  '36527bc9-d9bb-5d4b-b767-c66bc7107ca3',
  'Faz o primeiro contato, entende a demanda e encaminha para o setor certo, com uma pergunta por vez.',
  'É o primeiro atendimento: entende o que a pessoa precisa e passa para o setor certo da sua empresa, com uma pergunta por vez.',
  '["Encaminha, não resolve"]'::jsonb
);

-- Vendedor
SELECT pg_temp.cartao_0017(
  '172ee42e-af7e-53b3-8f86-f1bab9bccb9f',
  'Conduz o interessado da descoberta até a oferta, com produtos e condições oficiais.',
  'Conversa com quem quer comprar, apresenta os produtos, responde dúvidas e objeções e manda o link de compra quando o cliente diz sim.',
  '["Fecha a venda"]'::jsonb
);

-- Customer Success
SELECT pg_temp.cartao_0017(
  '6efb051f-9d52-5ad7-b923-16d8887753c1',
  'Acompanha o cliente depois da contratação: implantação, uso, dúvidas e riscos. Também cobre o pós-venda.',
  'Acompanha quem já é cliente: tira dúvidas de uso, ajuda na implantação, ouve a opinião do cliente e passa para a equipe o que for reclamação ou risco.',
  '["Depois da venda"]'::jsonb
);

-- Suporte
SELECT pg_temp.cartao_0017(
  'c93b8b9a-73ae-57e9-a35b-5d1210039ad9',
  'Recebe dúvidas e problemas, orienta procedimentos da base e encaminha o que precisa de um técnico.',
  'Ajuda quem está com dúvida ou problema no seu produto ou serviço, orienta o passo a passo da sua base e passa para um técnico o que não resolver.',
  '["Primeiro atendimento técnico"]'::jsonb
);

-- Gestor de Atendimento
SELECT pg_temp.cartao_0017(
  'c2d93413-8f27-50e7-bf08-902a06a1669b',
  'Apoia a gestão do atendimento com resumos e indicadores disponíveis. Não decide pelo gestor.',
  'Conversa com você, gestor. Mostra como está o atendimento agora, aponta filas, atendimentos parados e gargalos, e sugere o que fazer. Quem decide é você.',
  '["Fala com o gestor","Não atende clientes"]'::jsonb
);

-- Gestor de Relatórios
SELECT pg_temp.cartao_0017(
  '721c7a30-fac1-5c70-a642-43d80b00cc8c',
  'Entrega relatórios do atendimento e dos agentes de IA por período, com comparação e destaques. Não decide pelo gestor.',
  'Conversa com você, gestor, e entrega o relatório de um período: como foi o atendimento e o que os seus agentes de IA fizeram, com comparação e destaques. Quem decide é você.',
  '["Fala com o gestor","Não atende clientes"]'::jsonb
);
