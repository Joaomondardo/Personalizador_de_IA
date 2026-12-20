-- 0005: perguntas por agente (Frente P, decisões do João em 20/12/2026). Só dados, sem mudança de esquema.
--
-- 1. "Detalhes do objetivo" (`objetivo.descricao`) saiu do produto. Onde o texto existe, ele vai para o INÍCIO de `regras.cliente`, sem perder nada,
--    e a chave `objetivo.descricao` é removida:
--      - `agents.rascunho` (o rascunho de cada agente): movido aqui. `rascunho_hash` NÃO é recalculado (o SQL não reproduz o hash canônico da
--        aplicação); o agente não passa a constar "com alterações pendentes" por causa desta migração, e a primeira edição grava o hash certo.
--        Como o texto passa a estar em outra seção do prompt, o rascunho ganha outra "identidade de comportamento": o painel avisa que o prompt
--        mudou e pede novo teste antes de publicar de novo (efeito esperado, só nos agentes que tinham o texto).
--      - `agent_profiles.padroes` (o padrão de cada modelo do catálogo): idem.
--      - `agent_versions` (versões publicadas) e `test_snapshots`: IMUTÁVEIS (gatilho do banco), não são tocadas. O prompt compilado que o
--        agente publicado usa continua com o texto no lugar de antes, então nada muda no atendimento. Quando uma versão antiga é lida (restaurar,
--        comparar), a aplicação faz o mesmo movimento do texto na leitura (`moverDetalhesDoObjetivo`).
--      - `draft_revisions` (rascunhos substituídos): ficam como estão; a leitura também move o texto.
--    Se a lista já tem 50 regras (o máximo), o texto entra na primeira regra, em vez de abrir a 51ª.
-- 2. `agent_profiles.objetivos[].perguntasGuia` (lista de textos) vira `perguntas` (lista de objetos): cada texto vira uma pergunta de TEXTO CURTO
--    (limite padrão de 300, sem ele gravado), id `pergunta-N`. Nenhuma pergunta nova é criada aqui: os textos PROPOSTA (preço, Vendedor, Customer
--    Success, Suporte, Gestor) entram só pelo seed e pela tela do catálogo, depois da aprovação.
-- 3. `agent_profiles.permissoes`: a chave `objetivo.descricao` sai e `objetivo.respostas` herda o nível de `objetivo.id`. A aplicação já faz isso
--    na leitura; aqui o banco fica coerente.
--    `agent_profiles.limites`: a chave `objetivo.descricao` (já ignorada na leitura) também sai.

CREATE FUNCTION pg_temp.mover_detalhes_do_objetivo(c jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  texto text;
  regras jsonb;
  lista jsonb;
  nova jsonb;
  saida jsonb;
BEGIN
  IF c IS NULL OR jsonb_typeof(c) <> 'object' OR jsonb_typeof(c -> 'objetivo') IS DISTINCT FROM 'object' OR NOT (c -> 'objetivo' ? 'descricao') THEN
    RETURN c;
  END IF;
  -- btrim só tira espaços; o trim da aplicação tira também quebras de linha e tabulações.
  texto := regexp_replace(CASE WHEN jsonb_typeof(c #> '{objetivo,descricao}') = 'string' THEN c #>> '{objetivo,descricao}' ELSE '' END, '^\s+|\s+$', '', 'g');
  saida := c #- '{objetivo,descricao}';
  IF texto = '' THEN
    RETURN saida;
  END IF;
  regras := CASE WHEN jsonb_typeof(saida -> 'regras') = 'object' THEN saida -> 'regras' ELSE '{}'::jsonb END;
  lista := CASE WHEN jsonb_typeof(regras -> 'cliente') = 'array' THEN regras -> 'cliente' ELSE '[]'::jsonb END;
  IF jsonb_array_length(lista) >= 50 THEN
    nova := jsonb_set(lista, '{0}', to_jsonb(texto || E'\n' || (lista ->> 0)));
  ELSE
    nova := jsonb_build_array(texto) || lista;
  END IF;
  RETURN jsonb_set(saida, '{regras}', regras || jsonb_build_object('cliente', nova), true);
END;
$$;

UPDATE public.agents
   SET rascunho = pg_temp.mover_detalhes_do_objetivo(rascunho)
 WHERE jsonb_typeof(rascunho -> 'objetivo') = 'object' AND rascunho -> 'objetivo' ? 'descricao';

UPDATE public.agent_profiles
   SET padroes = pg_temp.mover_detalhes_do_objetivo(padroes)
 WHERE jsonb_typeof(padroes -> 'objetivo') = 'object' AND padroes -> 'objetivo' ? 'descricao';

UPDATE public.agent_profiles
   SET objetivos = (
     SELECT COALESCE(jsonb_agg(
       CASE
         WHEN jsonb_typeof(o) = 'object' AND o ? 'perguntasGuia' THEN
           (o - 'perguntasGuia') || jsonb_build_object('perguntas', COALESCE((
             SELECT jsonb_agg(jsonb_build_object('id', 'pergunta-' || g.n, 'texto', g.t, 'tipo', 'texto') ORDER BY g.n)
               FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(o -> 'perguntasGuia') = 'array' THEN o -> 'perguntasGuia' ELSE '[]'::jsonb END)
                    WITH ORDINALITY AS g(t, n)
           ), '[]'::jsonb))
         ELSE o
       END ORDER BY e.n), '[]'::jsonb)
       FROM jsonb_array_elements(objetivos) WITH ORDINALITY AS e(o, n)
   )
 WHERE jsonb_typeof(objetivos) = 'array' AND jsonb_array_length(objetivos) > 0 AND objetivos::text LIKE '%perguntasGuia%';

UPDATE public.agent_profiles
   SET permissoes = (permissoes - 'objetivo.descricao')
                    || CASE WHEN permissoes ? 'objetivo.respostas' THEN '{}'::jsonb
                            WHEN permissoes ? 'objetivo.id' THEN jsonb_build_object('objetivo.respostas', permissoes -> 'objetivo.id')
                            WHEN permissoes ? 'objetivo.descricao' THEN jsonb_build_object('objetivo.id', permissoes -> 'objetivo.descricao', 'objetivo.respostas', permissoes -> 'objetivo.descricao')
                            ELSE '{}'::jsonb END
 WHERE permissoes ? 'objetivo.descricao' OR (permissoes ? 'objetivo.id' AND NOT permissoes ? 'objetivo.respostas');

UPDATE public.agent_profiles SET limites = limites - 'objetivo.descricao' WHERE limites ? 'objetivo.descricao';
