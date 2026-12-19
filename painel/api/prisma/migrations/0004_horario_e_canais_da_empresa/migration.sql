-- 0004: horário de funcionamento e canais de contato da empresa no RASCUNHO dos dados da empresa (Frente H, itens 1 e 2).
-- Só acrescenta duas colunas opcionais (NULL = não informado); nada é reescrito. A versão publicada (empresa_versoes.dados, JSON)
-- já guarda campos novos sem mudar o esquema. As políticas por linha, o GRANT e o gatilho da tabela continuam valendo para as colunas novas.
-- `horario`: { dias: [7 x { aberto, periodos: [{ inicio, fim }] }] } (compartilhado/domain/horario-empresa.ts).
-- `canais`: telefone, WhatsApp, e-mail, site, endereço e redes (item 2; a coluna já nasce aqui para que a 0004 seja a única migração da frente).
ALTER TABLE public.empresa_rascunhos ADD COLUMN horario jsonb;
ALTER TABLE public.empresa_rascunhos ADD COLUMN canais jsonb;
