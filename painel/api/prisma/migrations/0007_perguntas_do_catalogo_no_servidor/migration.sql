-- 0007: o catálogo do servidor fica igual ao seed e às decisões do João de 20/12/2026 (Frente C). Só dados, sem mudança de esquema.
--
-- Por quê: o bootstrap não sobrescreve perfil que já existe (ON CONFLICT DO NOTHING) e a 0005 só converteu as perguntas-guia antigas em
-- perguntas de texto com id `pergunta-N`. No servidor, os perfis do catálogo ficaram com perguntas diferentes das do seed.
--
-- 1. Perguntas dos perfis do catálogo (ids fixos, idFixo('perfil:<chave>') de painel/api/scripts/lib/seed-dados.mjs):
--      - Financeiro e Recepcionista / Triagem: as perguntas mantêm o texto e passam a usar os ids do seed.
--      - SDR: saem "Quais regiões ou unidades a empresa atende?" e "Em qual etapa do CRM o card deve nascer?"; entra "O agente pode passar preço?".
--      - SDR consultivo: sai "Quais categorias de produto a empresa vende?"; entra a pergunta de preço.
--      - Vendedor: entra só a pergunta de preço. As outras perguntas PROPOSTA de Vendedor, Customer Success, Suporte e Gestor de Atendimento
--        NÃO são gravadas aqui (os textos ainda não foram aprovados): Customer Success, Suporte e Gestor não são tocados.
--    SÓ é alterado o perfil em que TODAS as perguntas ainda são exatamente as que a 0005 gerou (mesmos ids `pergunta-N`, mesmos textos, tipo
--    texto; objetivo que não está na lista abaixo precisa estar sem perguntas). Se a Upp já editou alguma pergunta do perfil, ele fica inteiro
--    como está. Por isso rodar de novo não muda nada: depois da troca, as perguntas já não são as da 0005.
--    Do objetivo só muda a lista `perguntas`; título, descrição e exemplos ficam como estão.
-- 2. Respostas já gravadas (só nos perfis alterados no passo 1): em `agents.rascunho.objetivo.respostas` (e no padrão do próprio perfil,
--    `agent_profiles.padroes.objetivo.respostas`), a resposta guardada com o id `pergunta-N` de uma pergunta que ficou vai para o id novo.
--      - Resposta de pergunta que SAIU não é apagada: fica no rascunho sem uso (não entra no prompt, a tela não mostra) e some na próxima vez
--        que o cliente alterar as respostas. É o mesmo que acontece quando a Upp remove uma pergunta pela tela do catálogo.
--      - `rascunho_hash` NÃO é recalculado, como na 0005 (o SQL não reproduz o hash da aplicação); a primeira edição grava o hash certo.
--      - `agent_versions` (versões publicadas) e `test_snapshots` são IMUTÁVEIS e não são tocadas: o agente publicado segue atendendo igual.
--        `draft_revisions` também ficam como estão.
-- 3. Faixa recomendada: em SDR e Recepcionista / Triagem, `padroes.ia.esforco` passa a "low" (faixa Econômica), só se `padroes.ia` ainda é
--    `gpt-6-luna` com "medium". Vale só para o padrão do perfil: nenhum agente é alterado.
-- `situacao_catalogo` não muda em nenhum perfil.

CREATE OR REPLACE FUNCTION pg_temp.levar_respostas_0007(respostas jsonb, ids jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  par record;
  saida jsonb := respostas;
BEGIN
  IF jsonb_typeof(respostas) IS DISTINCT FROM 'object' OR jsonb_typeof(ids) IS DISTINCT FROM 'object' THEN
    RETURN respostas;
  END IF;
  FOR par IN SELECT key AS de, value AS para FROM jsonb_each_text(ids) LOOP
    -- Se o id novo já tem resposta, nada é sobrescrito.
    IF saida ? par.de AND NOT saida ? par.para THEN
      saida := (saida - par.de) || jsonb_build_object(par.para, saida -> par.de);
    END IF;
  END LOOP;
  RETURN saida;
END;
$$;

-- `mapa`: { "<id do objetivo>": { "antes": [perguntas como a 0005 gerou], "depois": [perguntas do seed], "ids": { "pergunta-N": "id novo" } } }.
-- Devolve true quando o perfil foi alterado.
CREATE OR REPLACE FUNCTION pg_temp.catalogo_0007(perfil uuid, mapa jsonb) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  atuais jsonb;
  o jsonb;
  regra jsonb;
  novos jsonb := '[]'::jsonb;
  mudou boolean := false;
BEGIN
  SELECT objetivos INTO atuais FROM public.agent_profiles WHERE id = perfil FOR UPDATE;
  IF NOT FOUND OR atuais IS NULL OR jsonb_typeof(atuais) <> 'array' THEN
    RETURN false;
  END IF;
  FOR o IN SELECT e.o FROM jsonb_array_elements(atuais) WITH ORDINALITY AS e(o, n) ORDER BY e.n LOOP
    IF jsonb_typeof(o) <> 'object' THEN
      RETURN false;
    END IF;
    regra := mapa -> (o ->> 'id');
    -- Qualquer pergunta que não seja exatamente a que a 0005 gerou: a Upp já editou, o perfil inteiro fica como está.
    IF COALESCE(o -> 'perguntas', '[]'::jsonb) <> COALESCE(regra -> 'antes', '[]'::jsonb) THEN
      RETURN false;
    END IF;
    IF regra IS NULL THEN
      novos := novos || jsonb_build_array(o);
    ELSE
      novos := novos || jsonb_build_array(o || jsonb_build_object('perguntas', regra -> 'depois'));
      mudou := true;
    END IF;
  END LOOP;
  IF NOT mudou THEN
    RETURN false;
  END IF;

  UPDATE public.agent_profiles
     SET objetivos = novos,
         padroes = CASE
           WHEN jsonb_typeof(padroes #> '{objetivo,respostas}') = 'object'
             THEN jsonb_set(padroes, '{objetivo,respostas}', pg_temp.levar_respostas_0007(padroes #> '{objetivo,respostas}', mapa -> (padroes #>> '{objetivo,id}') -> 'ids'))
           ELSE padroes
         END
   WHERE id = perfil;

  UPDATE public.agents
     SET rascunho = jsonb_set(rascunho, '{objetivo,respostas}', pg_temp.levar_respostas_0007(rascunho #> '{objetivo,respostas}', mapa -> (rascunho #>> '{objetivo,id}') -> 'ids'))
   WHERE profile_id = perfil
     AND jsonb_typeof(rascunho #> '{objetivo,respostas}') = 'object'
     AND rascunho #> '{objetivo,respostas}' <> pg_temp.levar_respostas_0007(rascunho #> '{objetivo,respostas}', mapa -> (rascunho #>> '{objetivo,id}') -> 'ids');

  RETURN true;
END;
$$;

-- Financeiro: só os ids mudam.
SELECT pg_temp.catalogo_0007('5ed68bcb-64fd-54d4-ac50-94915e7fed8e', $j${
  "segunda-via": {
    "antes": [
      {
        "id": "pergunta-1",
        "texto": "Quais documentos o contato costuma pedir?",
        "tipo": "texto"
      },
      {
        "id": "pergunta-2",
        "texto": "Onde ficam as orientações oficiais de pagamento?",
        "tipo": "texto"
      }
    ],
    "depois": [
      {
        "id": "documentos-pedidos",
        "texto": "Quais documentos o contato costuma pedir?",
        "tipo": "texto"
      },
      {
        "id": "orientacoes-pagamento",
        "texto": "Onde ficam as orientações oficiais de pagamento?",
        "tipo": "texto"
      }
    ],
    "ids": {
      "pergunta-1": "documentos-pedidos",
      "pergunta-2": "orientacoes-pagamento"
    }
  },
  "comprovantes": {
    "antes": [
      {
        "id": "pergunta-1",
        "texto": "Quem confere os comprovantes?",
        "tipo": "texto"
      }
    ],
    "depois": [
      {
        "id": "quem-confere",
        "texto": "Quem confere os comprovantes?",
        "tipo": "texto"
      }
    ],
    "ids": {
      "pergunta-1": "quem-confere"
    }
  }
}$j$::jsonb); -- catalogo-financeiro

-- SDR: saem "Quais regiões ou unidades a empresa atende?" e "Em qual etapa do CRM o card deve nascer?"; entra a pergunta de preço nos dois objetivos.
SELECT pg_temp.catalogo_0007('a0a6893c-e7c8-59fe-a1d8-e22f6e4ffb2b', $j${
  "qualificar": {
    "antes": [
      {
        "id": "pergunta-1",
        "texto": "Que informações separam um interessado pronto para o comercial?",
        "tipo": "texto"
      },
      {
        "id": "pergunta-2",
        "texto": "Quais regiões ou unidades a empresa atende?",
        "tipo": "texto"
      }
    ],
    "depois": [
      {
        "id": "interessado-pronto",
        "texto": "Que informações separam um interessado pronto para o comercial?",
        "tipo": "texto"
      },
      {
        "id": "passa-preco",
        "texto": "O agente pode passar preço?",
        "tipo": "sim_nao",
        "instrucaoSim": "Pode informar preço, mas só os que estiverem na base de conhecimento. Se o preço pedido não estiver lá, não invente: diga que a equipe comercial passa o valor e encaminhe o contato.",
        "instrucaoNao": "Não informe preço. Diga que a equipe comercial passa o valor e encaminhe o contato para ela. Nunca invente preço."
      }
    ],
    "ids": {
      "pergunta-1": "interessado-pronto"
    }
  },
  "registrar-crm": {
    "antes": [
      {
        "id": "pergunta-1",
        "texto": "Em qual etapa do CRM o card deve nascer?",
        "tipo": "texto"
      }
    ],
    "depois": [
      {
        "id": "passa-preco",
        "texto": "O agente pode passar preço?",
        "tipo": "sim_nao",
        "instrucaoSim": "Pode informar preço, mas só os que estiverem na base de conhecimento. Se o preço pedido não estiver lá, não invente: diga que a equipe comercial passa o valor e encaminhe o contato.",
        "instrucaoNao": "Não informe preço. Diga que a equipe comercial passa o valor e encaminhe o contato para ela. Nunca invente preço."
      }
    ],
    "ids": {}
  }
}$j$::jsonb); -- catalogo-sdr

-- SDR consultivo: sai "Quais categorias de produto a empresa vende?"; entra a pergunta de preço.
SELECT pg_temp.catalogo_0007('7b91c7d3-5897-55f8-80c2-87db64bfa0bf', $j${
  "consultoria": {
    "antes": [
      {
        "id": "pergunta-1",
        "texto": "Quais categorias de produto a empresa vende?",
        "tipo": "texto"
      },
      {
        "id": "pergunta-2",
        "texto": "Que perguntas ajudam a entender a aplicação?",
        "tipo": "texto"
      }
    ],
    "depois": [
      {
        "id": "perguntas-aplicacao",
        "texto": "Que perguntas ajudam a entender a aplicação?",
        "tipo": "texto"
      },
      {
        "id": "passa-preco",
        "texto": "O agente pode passar preço?",
        "tipo": "sim_nao",
        "instrucaoSim": "Pode informar preço, mas só os que estiverem na base de conhecimento. Se o preço pedido não estiver lá, não invente: diga que a equipe comercial passa o valor e encaminhe o contato.",
        "instrucaoNao": "Não informe preço. Diga que a equipe comercial passa o valor e encaminhe o contato para ela. Nunca invente preço."
      }
    ],
    "ids": {
      "pergunta-2": "perguntas-aplicacao"
    }
  },
  "triagem-setores": {
    "antes": [
      {
        "id": "pergunta-1",
        "texto": "Quais setores recebem atendimento?",
        "tipo": "texto"
      }
    ],
    "depois": [
      {
        "id": "setores-atendidos",
        "texto": "Quais setores recebem atendimento?",
        "tipo": "texto"
      }
    ],
    "ids": {
      "pergunta-1": "setores-atendidos"
    }
  }
}$j$::jsonb); -- catalogo-sdr-consultivo

-- Recepcionista / Triagem: só os ids mudam.
SELECT pg_temp.catalogo_0007('36527bc9-d9bb-5d4b-b767-c66bc7107ca3', $j${
  "triagem": {
    "antes": [
      {
        "id": "pergunta-1",
        "texto": "Quais setores recebem atendimento e o que cada um resolve?",
        "tipo": "texto"
      },
      {
        "id": "pergunta-2",
        "texto": "O que conta como urgente?",
        "tipo": "texto"
      }
    ],
    "depois": [
      {
        "id": "setores-e-assuntos",
        "texto": "Quais setores recebem atendimento e o que cada um resolve?",
        "tipo": "texto"
      },
      {
        "id": "o-que-e-urgente",
        "texto": "O que conta como urgente?",
        "tipo": "texto"
      }
    ],
    "ids": {
      "pergunta-1": "setores-e-assuntos",
      "pergunta-2": "o-que-e-urgente"
    }
  }
}$j$::jsonb); -- catalogo-recepcionista

-- Vendedor (rascunho no catálogo): entra só a pergunta de preço. As outras perguntas PROPOSTA do seed NÃO entram.
SELECT pg_temp.catalogo_0007('172ee42e-af7e-53b3-8f86-f1bab9bccb9f', $j${
  "vender": {
    "antes": [],
    "depois": [
      {
        "id": "passa-preco",
        "texto": "O agente pode passar preço?",
        "tipo": "sim_nao",
        "instrucaoSim": "Pode informar preço, mas só os que estiverem na base de conhecimento. Se o preço pedido não estiver lá, não invente: diga que a equipe comercial passa o valor e encaminhe o contato.",
        "instrucaoNao": "Não informe preço. Diga que a equipe comercial passa o valor e encaminhe o contato para ela. Nunca invente preço."
      }
    ],
    "ids": {}
  }
}$j$::jsonb); -- catalogo-vendedor

-- Faixa recomendada (Econômica) no padrão de SDR e Recepcionista / Triagem, só onde o padrão ainda é gpt-6-luna com "medium".
UPDATE public.agent_profiles
   SET padroes = jsonb_set(padroes, '{ia,esforco}', '"low"'::jsonb)
 WHERE id IN ('a0a6893c-e7c8-59fe-a1d8-e22f6e4ffb2b', '36527bc9-d9bb-5d4b-b767-c66bc7107ca3') -- catalogo-sdr, catalogo-recepcionista
   AND padroes #>> '{ia,modelo}' = 'gpt-6-luna'
   AND padroes #>> '{ia,esforco}' = 'medium';
