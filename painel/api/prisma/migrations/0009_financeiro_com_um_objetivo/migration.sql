-- 0009: o Financeiro do catálogo fica com um objetivo só (QA de 21/12/2026, achado 2). Só dados, sem mudança de esquema.
--
-- Por quê: a esteira por agente (seção 3.4, aprovada no PR #48) não tem escolha de objetivo no Financeiro: o que ele atende vem da pergunta
-- "Quais pedidos ele atende?". No servidor o perfil tem dois objetivos (`segunda-via` e `comprovantes`) com as mesmas perguntas, e o cliente
-- escolhe o objetivo e logo depois responde a mesma coisa. O bootstrap e o seed não alteram perfil que já existe (ON CONFLICT DO NOTHING).
--
-- SÓ é alterado o perfil Financeiro (id fixo, idFixo('perfil:catalogo-financeiro')) cujos objetivos ainda são exatamente os dois ids
-- `segunda-via` e `comprovantes`. Se a Upp já mudou a lista de objetivos pela tela, nada é tocado (nem o perfil, nem os agentes).
-- Por isso rodar de novo não muda nada: depois da troca, o perfil já não tem os dois objetivos.
--
-- 1. Perfil: fica só o objetivo `segunda-via`, com as perguntas e os exemplos que ele já tem no servidor (o que a Upp editou nele fica).
--    O título e a descrição passam a ser os do seed, só se ainda forem os da 0008 (texto editado pela Upp fica). O objetivo `comprovantes`
--    sai. Se o padrão do perfil apontava para `comprovantes` (`padroes.objetivo.id`), passa a apontar para `segunda-via`.
-- 2. Agentes deste perfil com o objetivo `comprovantes` no rascunho (`agents.rascunho.objetivo.id`): passam para `segunda-via`.
--      - As respostas (`rascunho.objetivo.respostas`) NÃO são tocadas: os dois objetivos têm as mesmas perguntas, com os mesmos ids, então
--        toda resposta continua valendo.
--      - Agente sem objetivo escolhido não é alterado (continua escolhendo na tela, agora com uma opção só). Agente novo já nasce com o
--        objetivo (a criação marca o objetivo quando o modelo tem um só).
--      - `rascunho_hash` NÃO é recalculado, como na 0005 e na 0007 (o SQL não reproduz o hash da aplicação); a primeira edição grava o certo.
--      - `agent_versions` (versões publicadas), `test_snapshots` e `draft_revisions` são IMUTÁVEIS e não são tocadas: o agente publicado
--        segue atendendo igual, com o texto do objetivo que tinha quando foi publicado.
-- `situacao_catalogo`, perguntas, cards, obrigatórios, permissões e ações não mudam.

DO $$
DECLARE
  perfil constant uuid := '5ed68bcb-64fd-54d4-ac50-94915e7fed8e';
  titulo_0008 constant text := 'Enviar segunda via e tirar dúvidas de cobrança';
  descricao_0008 constant text := 'Ajuda o contato a encontrar boletos, notas e títulos em aberto.';
  titulo_novo constant text := 'Atender os pedidos do financeiro';
  descricao_nova constant text := 'Orienta sobre boletos, notas e comprovantes, reúne os dados e passa para a equipe o que precisa de conferência.';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.agent_profiles p
     WHERE p.id = perfil
       AND jsonb_typeof(p.objetivos) = 'array'
       AND (SELECT array_agg(o ->> 'id' ORDER BY o ->> 'id') FROM jsonb_array_elements(p.objetivos) AS o) = ARRAY['comprovantes', 'segunda-via']
  ) THEN
    RETURN;
  END IF;

  UPDATE public.agent_profiles p
     SET objetivos = (
           SELECT jsonb_build_array(
                    o
                    || CASE WHEN o ->> 'titulo' = titulo_0008 THEN jsonb_build_object('titulo', titulo_novo) ELSE '{}'::jsonb END
                    || CASE WHEN o ->> 'descricao' = descricao_0008 THEN jsonb_build_object('descricao', descricao_nova) ELSE '{}'::jsonb END)
             FROM jsonb_array_elements(p.objetivos) AS o
            WHERE o ->> 'id' = 'segunda-via'),
         padroes = CASE WHEN p.padroes #>> '{objetivo,id}' = 'comprovantes' THEN jsonb_set(p.padroes, '{objetivo,id}', '"segunda-via"'::jsonb) ELSE p.padroes END,
         atualizado_em = now()
   WHERE p.id = perfil;

  UPDATE public.agents a
     SET rascunho = jsonb_set(a.rascunho, '{objetivo,id}', '"segunda-via"'::jsonb)
   WHERE a.profile_id = perfil
     AND a.rascunho #>> '{objetivo,id}' = 'comprovantes';
END
$$;
