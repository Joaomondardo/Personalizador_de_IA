-- 0012: os dois Gestores leem o que os agentes de IA fizeram (GA-1, 21/12/2026). Só dados, sem mudança de esquema.
--
-- Por quê: o bootstrap e o seed não alteram perfil que já existe (ON CONFLICT DO NOTHING), então a habilidade nova só chegaria a
-- instalação nova.
--
-- 1. Catálogo de habilidades: entra `ler_atividade_agentes`, igual à do seed. Se já existir, nada muda.
-- 2. Gestor de Atendimento (idFixo('perfil:catalogo-gestor')): a habilidade entra travada (`leitura`: o cliente vê e não desliga) e ligada no
--    padrão, no fim da lista.
-- 3. Gestor de Relatórios (idFixo('perfil:catalogo-gestor-relatorios')): entra travada. Não entra no padrão porque quem liga é o objetivo
--    escolhido ("Relatório dos agentes de IA" ou "Os dois relatórios").
--
-- NÃO toca `agents`, `agent_versions`, `test_snapshots` nem `draft_revisions`: agente que já existe continua sem a habilidade até o cliente
-- trocar o objetivo (Relatórios) ou a Upp ligá-la, e a versão publicada só muda quando for publicada de novo.
--
-- Rodar de novo não muda nada, nem `atualizado_em`: só é alterado o perfil que ainda não tem a habilidade.
--
-- Numeração: a 0010 (respostas por id) e a 0011 (obrigatório se) são de outras branches abertas. Esta não depende delas.

INSERT INTO public.skills (chave, nome, descricao, tipo, fase, implementada, habilitada, ordem, atualizado_em)
VALUES (
  'ler_atividade_agentes',
  'Ler o que os agentes de IA fizeram',
  'Conversas atendidas, transferências, atendimentos concluídos, cards no CRM e uso de IA de cada agente.',
  'leitura', 1, true, true, 17, now()
)
ON CONFLICT (chave) DO NOTHING;

UPDATE public.agent_profiles
   SET habilidades = habilidades || '{"ler_atividade_agentes":"leitura"}'::jsonb,
       padroes = jsonb_set(padroes, '{habilidades,ativas}', COALESCE(padroes #> '{habilidades,ativas}', '[]'::jsonb) || '["ler_atividade_agentes"]'::jsonb),
       atualizado_em = now()
 WHERE id = 'c2d93413-8f27-50e7-bf08-902a06a1669b'
   AND jsonb_typeof(habilidades) = 'object' AND NOT habilidades ? 'ler_atividade_agentes'
   AND jsonb_typeof(padroes -> 'habilidades') = 'object'
   AND jsonb_typeof(COALESCE(padroes #> '{habilidades,ativas}', '[]'::jsonb)) = 'array';

UPDATE public.agent_profiles
   SET habilidades = habilidades || '{"ler_atividade_agentes":"leitura"}'::jsonb,
       atualizado_em = now()
 WHERE id = '721c7a30-fac1-5c70-a642-43d80b00cc8c'
   AND jsonb_typeof(habilidades) = 'object' AND NOT habilidades ? 'ler_atividade_agentes';
