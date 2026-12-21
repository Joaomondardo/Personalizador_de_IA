-- 0010: respostas guardadas pelo id da opção, opção "Outro" e tipo link (Frente T, PR T1, 21/12/2026). Só dados, sem mudança de esquema.
--
-- Por quê: até a 0008 as opções das perguntas "escolha" e "multipla" eram só textos, e a resposta do agente guardava o texto marcado. Se a
-- Upp trocasse o texto de uma opção, a resposta deixava de valer. Agora cada opção tem id estável e a resposta guarda o id.
--
-- 1. Catálogo (todos os perfis, em todos os objetivos): pergunta "escolha" ou "multipla" cujas opções ainda são uma lista de textos passa a
--    ter opções {id, texto}, com id `op-1`, `op-2`... na ordem em que estão. O texto não muda (só perde espaços nas pontas, como a
--    aplicação já fazia). É o mesmo formato que a aplicação lê para o catálogo antigo, então nada muda na tela nem no prompt.
-- 2. Só nas perguntas que estão exatamente como a 0008 gravou (a Upp não editou): liga "Outro" (permiteOutro) nas 4 perguntas em que a
--    esteira traz "Outro (texto, até 60)" e troca para o tipo link a "Página de status dos serviços (link)" do Suporte. Pergunta que a Upp
--    editou fica como está (só o passo 1 vale para ela).
--      - SDR (catalogo-sdr), "O que o SDR descobre antes de passar para o vendedor?" (objetivos qualificar e registrar-crm).
--      - Vendedor (catalogo-vendedor), "O que ele pergunta antes de oferecer?".
--      - Financeiro (catalogo-financeiro), "O que ele pede antes de passar para a equipe?" (objetivo segunda-via; o comprovantes saiu na 0009).
--      - Suporte (catalogo-suporte), "O que ele pergunta antes de orientar?" e "Página de status dos serviços (link)".
-- 3. Respostas já gravadas, em `agents.rascunho.objetivo.respostas` e no padrão do perfil (`agent_profiles.padroes.objetivo.respostas`):
--    a resposta de uma pergunta "escolha" ou "multipla" do objetivo escolhido que guarda o TEXTO de uma opção passa a guardar o id dela.
--    Texto que não bate com nenhuma opção fica como está (a aplicação lê os dois formatos; ele não conta como resposta, como antes).
--    Resposta antiga da página de status que não é link também fica como está: a tela mostra o erro e ela não entra no prompt.
--      - `rascunho_hash` NÃO é recalculado e continua certo: o hash da aplicação é calculado sobre o texto da opção, não sobre o id.
--      - `agent_versions` (versões publicadas), `test_snapshots` e `draft_revisions` são IMUTÁVEIS e não são tocadas. Uma versão antiga
--        restaurada tem as respostas convertidas pela aplicação ao voltar para o rascunho.
-- Rodar de novo não muda nada: depois da primeira vez as opções já têm id e as respostas já guardam o id.

-- Lista de textos -> lista de {id, texto}. Qualquer outra coisa (já convertida, vazia, misturada) volta como está.
CREATE OR REPLACE FUNCTION pg_temp.opcoes_0010(opcoes jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN jsonb_typeof(opcoes) = 'array' AND jsonb_array_length(opcoes) > 0
         AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(opcoes) AS e(v) WHERE jsonb_typeof(e.v) <> 'string')
      THEN (SELECT jsonb_agg(jsonb_build_object('id', 'op-' || a.n, 'texto', btrim(a.v #>> '{}')) ORDER BY a.n)
              FROM jsonb_array_elements(opcoes) WITH ORDINALITY AS a(v, n))
    ELSE opcoes
  END
$$;

-- `ajustes`: [{ "antes": pergunta como a 0008 gravou, "depois": a mesma pergunta com Outro ou com o tipo link }] do perfil.
CREATE OR REPLACE FUNCTION pg_temp.perguntas_0010(perguntas jsonb, ajustes jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  p jsonb;
  ajuste jsonb;
  saida jsonb := '[]'::jsonb;
BEGIN
  IF jsonb_typeof(perguntas) IS DISTINCT FROM 'array' THEN
    RETURN perguntas;
  END IF;
  FOR p IN SELECT e.p FROM jsonb_array_elements(perguntas) WITH ORDINALITY AS e(p, n) ORDER BY e.n LOOP
    IF jsonb_typeof(p) = 'object' THEN
      FOR ajuste IN SELECT a.v FROM jsonb_array_elements(COALESCE(ajustes, '[]'::jsonb)) AS a(v) LOOP
        IF p = ajuste -> 'antes' THEN
          p := ajuste -> 'depois';
        END IF;
      END LOOP;
      IF p ->> 'tipo' IN ('escolha', 'multipla') AND p ? 'opcoes' THEN
        p := jsonb_set(p, '{opcoes}', pg_temp.opcoes_0010(p -> 'opcoes'));
      END IF;
    END IF;
    saida := saida || jsonb_build_array(p);
  END LOOP;
  RETURN saida;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.objetivos_0010(objetivos jsonb, ajustes jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN jsonb_typeof(objetivos) IS DISTINCT FROM 'array' THEN objetivos
    ELSE COALESCE((
      SELECT jsonb_agg(CASE WHEN jsonb_typeof(a.o) = 'object' AND a.o ? 'perguntas'
                            THEN jsonb_set(a.o, '{perguntas}', pg_temp.perguntas_0010(a.o -> 'perguntas', ajustes))
                            ELSE a.o END ORDER BY a.n)
        FROM jsonb_array_elements(objetivos) WITH ORDINALITY AS a(o, n)), '[]'::jsonb)
  END
$$;

-- O id da opção para um valor guardado: o próprio id, ou o id da opção com esse texto. NULL = não bate com nenhuma opção.
CREATE OR REPLACE FUNCTION pg_temp.id_da_opcao_0010(opcoes jsonb, valor text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(
    (SELECT o ->> 'id' FROM jsonb_array_elements(opcoes) AS e(o) WHERE jsonb_typeof(o) = 'object' AND o ->> 'id' = btrim(valor) LIMIT 1),
    (SELECT o ->> 'id' FROM jsonb_array_elements(opcoes) AS e(o) WHERE jsonb_typeof(o) = 'object' AND o ->> 'texto' = btrim(valor) LIMIT 1))
$$;

-- Respostas de um objetivo com o texto das opções trocado pelo id. Só mexe em resposta de pergunta "escolha"/"multipla" do objetivo.
CREATE OR REPLACE FUNCTION pg_temp.respostas_0010(respostas jsonb, perguntas jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  p jsonb;
  v jsonb;
  id text;
  saida jsonb := respostas;
BEGIN
  IF jsonb_typeof(respostas) IS DISTINCT FROM 'object' OR jsonb_typeof(perguntas) IS DISTINCT FROM 'array' THEN
    RETURN respostas;
  END IF;
  FOR p IN SELECT e.p FROM jsonb_array_elements(perguntas) AS e(p) LOOP
    CONTINUE WHEN jsonb_typeof(p) <> 'object' OR p ->> 'tipo' NOT IN ('escolha', 'multipla')
                  OR jsonb_typeof(p -> 'opcoes') IS DISTINCT FROM 'array' OR NOT saida ? (p ->> 'id');
    v := saida -> (p ->> 'id');
    IF jsonb_typeof(v) = 'string' THEN
      id := pg_temp.id_da_opcao_0010(p -> 'opcoes', v #>> '{}');
      IF id IS NOT NULL THEN
        saida := jsonb_set(saida, ARRAY[p ->> 'id'], to_jsonb(id));
      END IF;
    ELSIF jsonb_typeof(v) = 'array' THEN
      -- Cada item que bate vira o id; o que não bate fica como está. Item repetido depois da troca sai (fica o primeiro).
      saida := jsonb_set(saida, ARRAY[p ->> 'id'], COALESCE((
        SELECT jsonb_agg(t.item ORDER BY t.n)
          FROM (SELECT x.item, x.n, row_number() OVER (PARTITION BY x.item ORDER BY x.n) AS vez
                  FROM (SELECT CASE WHEN jsonb_typeof(a.v) = 'string'
                                    THEN COALESCE(to_jsonb(pg_temp.id_da_opcao_0010(p -> 'opcoes', a.v #>> '{}')), a.v)
                                    ELSE a.v END AS item, a.n
                          FROM jsonb_array_elements(v) WITH ORDINALITY AS a(v, n)) AS x) AS t
         WHERE t.vez = 1), '[]'::jsonb));
    END IF;
  END LOOP;
  RETURN saida;
END;
$$;

-- As perguntas do objetivo `objetivo` dentro de `objetivos` (NULL se não houver).
CREATE OR REPLACE FUNCTION pg_temp.perguntas_do_objetivo_0010(objetivos jsonb, objetivo text) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT o -> 'perguntas' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(objetivos) = 'array' THEN objetivos ELSE '[]'::jsonb END) AS e(o)
   WHERE jsonb_typeof(o) = 'object' AND o ->> 'id' = objetivo LIMIT 1
$$;

-- Passos 1 e 2: catálogo. Os ajustes de cada perfil usam as perguntas exatamente como a 0008 gravou.
UPDATE public.agent_profiles AS ap
   SET objetivos = pg_temp.objetivos_0010(ap.objetivos, aj.ajustes),
       atualizado_em = now()
  FROM (SELECT p.id, COALESCE(x.ajustes, '[]'::jsonb) AS ajustes
          FROM public.agent_profiles AS p
          LEFT JOIN (VALUES
            -- catalogo-sdr
            ('a0a6893c-e7c8-59fe-a1d8-e22f6e4ffb2b'::uuid, $j$[{
              "antes": {"id":"o-que-descobre","texto":"O que o SDR descobre antes de passar para o vendedor?","tipo":"multipla","opcoes":["Cidade ou região","Produto de interesse","Para quando precisa","Tamanho ou quantidade","Pessoa ou empresa"],"maximo":3,"obrigatoria":true},
              "depois": {"id":"o-que-descobre","texto":"O que o SDR descobre antes de passar para o vendedor?","tipo":"multipla","opcoes":["Cidade ou região","Produto de interesse","Para quando precisa","Tamanho ou quantidade","Pessoa ou empresa"],"maximo":3,"obrigatoria":true,"permiteOutro":true}
            }]$j$::jsonb),
            -- catalogo-vendedor
            ('172ee42e-af7e-53b3-8f86-f1bab9bccb9f'::uuid, $j$[{
              "antes": {"id":"antes-de-oferecer","texto":"O que ele pergunta antes de oferecer?","tipo":"multipla","opcoes":["Para quem é","O que precisa resolver","Quantidade","Para quando precisa","Quanto pretende investir"],"maximo":3,"aviso":"Sem isso, ele pode oferecer o produto antes de entender o que o cliente precisa, e a chance de venda cai."},
              "depois": {"id":"antes-de-oferecer","texto":"O que ele pergunta antes de oferecer?","tipo":"multipla","opcoes":["Para quem é","O que precisa resolver","Quantidade","Para quando precisa","Quanto pretende investir"],"maximo":3,"permiteOutro":true,"aviso":"Sem isso, ele pode oferecer o produto antes de entender o que o cliente precisa, e a chance de venda cai."}
            }]$j$::jsonb),
            -- catalogo-financeiro
            ('5ed68bcb-64fd-54d4-ac50-94915e7fed8e'::uuid, $j$[{
              "antes": {"id":"pede-antes","texto":"O que ele pede antes de passar para a equipe?","tipo":"multipla","opcoes":["CPF ou CNPJ","Número da nota ou do boleto","Mês de referência"],"maximo":3,"aviso":"Sem isso, sua equipe recebe o pedido sem os dados e precisa perguntar tudo de novo ao cliente."},
              "depois": {"id":"pede-antes","texto":"O que ele pede antes de passar para a equipe?","tipo":"multipla","opcoes":["CPF ou CNPJ","Número da nota ou do boleto","Mês de referência"],"maximo":3,"permiteOutro":true,"aviso":"Sem isso, sua equipe recebe o pedido sem os dados e precisa perguntar tudo de novo ao cliente."}
            }]$j$::jsonb),
            -- catalogo-suporte
            ('c93b8b9a-73ae-57e9-a35b-5d1210039ad9'::uuid, $j$[{
              "antes": {"id":"o-que-pergunta","texto":"O que ele pergunta antes de orientar?","tipo":"multipla","opcoes":["O que o cliente tentou fazer","O que apareceu na tela","Desde quando acontece","Em qual aparelho ou sistema","Print ou foto do problema"],"maximo":3,"obrigatoria":true},
              "depois": {"id":"o-que-pergunta","texto":"O que ele pergunta antes de orientar?","tipo":"multipla","opcoes":["O que o cliente tentou fazer","O que apareceu na tela","Desde quando acontece","Em qual aparelho ou sistema","Print ou foto do problema"],"maximo":3,"obrigatoria":true,"permiteOutro":true}
            }, {
              "antes": {"id":"pagina-status","texto":"Página de status dos serviços (link)","tipo":"texto","aviso":"Sem isso, quando algo cair para todos, ele trata como problema de um cliente só e sua equipe recebe vários chamados iguais."},
              "depois": {"id":"pagina-status","texto":"Página de status dos serviços (link)","tipo":"link","aviso":"Sem isso, quando algo cair para todos, ele trata como problema de um cliente só e sua equipe recebe vários chamados iguais."}
            }]$j$::jsonb)
          ) AS x(id, ajustes) ON x.id = p.id) AS aj
 WHERE ap.id = aj.id
   AND pg_temp.objetivos_0010(ap.objetivos, aj.ajustes) IS DISTINCT FROM ap.objetivos;

-- Passo 3: respostas no padrão do perfil (objetivo escolhido no padrão, perguntas do próprio perfil).
UPDATE public.agent_profiles AS ap
   SET padroes = jsonb_set(ap.padroes, '{objetivo,respostas}',
         pg_temp.respostas_0010(ap.padroes #> '{objetivo,respostas}', pg_temp.perguntas_do_objetivo_0010(ap.objetivos, ap.padroes #>> '{objetivo,id}'))),
       atualizado_em = now()
 WHERE jsonb_typeof(ap.padroes #> '{objetivo,respostas}') = 'object'
   AND pg_temp.respostas_0010(ap.padroes #> '{objetivo,respostas}', pg_temp.perguntas_do_objetivo_0010(ap.objetivos, ap.padroes #>> '{objetivo,id}'))
       IS DISTINCT FROM ap.padroes #> '{objetivo,respostas}';

-- Passo 3: respostas no rascunho dos agentes (perguntas do perfil do agente, objetivo escolhido no rascunho). `atualizado_em` do agente
-- não muda: o cliente não editou nada.
UPDATE public.agents AS a
   SET rascunho = jsonb_set(a.rascunho, '{objetivo,respostas}',
         pg_temp.respostas_0010(a.rascunho #> '{objetivo,respostas}', pg_temp.perguntas_do_objetivo_0010(p.objetivos, a.rascunho #>> '{objetivo,id}')))
  FROM public.agent_profiles AS p
 WHERE p.id = a.profile_id
   AND jsonb_typeof(a.rascunho #> '{objetivo,respostas}') = 'object'
   AND pg_temp.respostas_0010(a.rascunho #> '{objetivo,respostas}', pg_temp.perguntas_do_objetivo_0010(p.objetivos, a.rascunho #>> '{objetivo,id}'))
       IS DISTINCT FROM a.rascunho #> '{objetivo,respostas}';
