// Migração aplicada é congelada (docs/migracoes.md, 18/12/2026): o servidor marca a migração como aplicada e não relê o arquivo,
// então uma edição nunca chega lá e o banco de produção diverge da main sem aviso. Mudança de esquema só em migração nova.
// Ao criar uma migração nova, acrescente aqui o resumo dela depois que entrar na main.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const pasta = join(__dirname, '..', '..', '..', 'prisma', 'migrations');

/** sha256 do migration.sql com fim de linha LF (o checkout pode trocar para CRLF sem mudar o conteúdo). */
const resumo = (nome: string) => createHash('sha256').update(readFileSync(join(pasta, nome, 'migration.sql'), 'utf8').replace(/\r\n/g, '\n')).digest('hex');

const CONGELADAS: Record<string, string> = {
  // Aplicada no servidor em 18/12/2026 (commit 794fc5c).
  '0001_inicial': '53f9dcace9e5ca00e95dcdaf60768b3f95e58126b51f183530ebc2883c63db7c',
  '0002_catalogo_e_cards_da_base': 'fefb30f320ecc2babf37989b15f6d7c08303ad43a69dfc583ea657d9fbdf0514',
  // Só dados: cards da base dos 4 modelos em rascunho (teste em migracao-0003.integracao.spec.ts).
  '0003_cards_dos_modelos_em_rascunho': 'e1afff70cd265b1136e93f2b5e3893894fd940c21e683a102a2cca7caf6f0a93',
  // DEV-361, P13: o livro `upp_role_grants` aceita o acesso de equipe (papel UPP). Teste em migracao-0018.integracao.spec.ts. Fica aqui no meio
  // porque outras branches acrescentam as delas no fim da lista; a ordem não importa.
  '0018_acesso_de_equipe_upp': '26cad5fe3adfa980f986eabba3b982a3497717ab6f206c97cc681b7638bd027a',
  // Frente H: colunas opcionais `horario` e `canais` no rascunho dos dados da empresa (teste em migracao-0004.integracao.spec.ts).
  '0004_horario_e_canais_da_empresa': '39de07e9ce62185501407d4c4a7ae72ca30343e27dee2bbb5c59b6ec97ba5fa9',
  // Frente P: perguntas por agente (objetivo.descricao → regras do cliente; perguntasGuia → perguntas). Teste em migracao-0005.integracao.spec.ts.
  '0005_perguntas_por_agente': '9f30f109f053bb4e1cbdf18d8401ce5bfa6a410830914a4fffe75d985237fe90',
  // Frente F: coluna opcional `faixas` em `providers` (tabela das 3 faixas do Modelo de IA) e valores iniciais luna/sol (PR da Frente F).
  '0006_faixas_do_provedor': 'cf3ad56d914ddeebc36f7403010bb79964ecc7d44861830ab03c6ee851a23265',
  // Frente C: só dados. Perguntas do catálogo do servidor iguais às do seed (só em perfil que a Upp não editou), respostas levadas para os
  // ids novos e raciocínio padrão baixo em SDR e Recepcionista / Triagem. Teste em migracao-0007.integracao.spec.ts.
  '0007_perguntas_do_catalogo_no_servidor': '4e1f332c697b8e453a7102ae49ccc01bde2f8683bbec6f5383700e91574a8633',
  // Esteira por agente (Ruda, 21/12): só dados. Catálogo do servidor igual ao seed (perguntas obrigatórias e de várias opções, cards,
  // situação), ações do Customer Success e demonstração fora do catálogo. Teste em migracao-0008.integracao.spec.ts.
  '0008_catalogo_da_esteira_por_agente': '0535c985043cc39cff30e6c53ad7970f2b6749d4d4b3b776620513b52a1bcc2c',
  // QA de 21/12 (achado 2): só dados. O Financeiro do catálogo fica com um objetivo só (sai "comprovantes"; os agentes que o tinham passam
  // para "segunda-via", com as respostas). Teste em migracao-0009.integracao.spec.ts.
  '0009_financeiro_com_um_objetivo': '753f8bd5e9cad477edb176feeb15b1b7ad7cc319d9c073f627dccf5c4a18bb19',
  // Frente T (PR T1): só dados. Opções do catálogo com id, "Outro" nas 4 perguntas da esteira, página de status do Suporte como link e
  // respostas guardadas pelo texto levadas para o id. Teste em migracao-0010.integracao.spec.ts.
  '0010_respostas_pelo_id_da_opcao': '5e409c43cb974810fba0178da5c186aa47b2f974ab8d0d6f7f4164996c9eaed4',
  // Frente T (PR T2): só dados. "Obrigatório se" no catálogo: cards do Financeiro, Customer Success e Gestor de Relatórios e exigências do SDR.
  // Teste em migracao-0011.integracao.spec.ts.
  '0011_obrigatorio_se_do_catalogo': '454221c8a8ae4a1ecfd8af41b00aa163257cd1f8529fa3ef5a85c72dbce35ebd',
  // GA-1 (Gestores): só dados. Habilidade "Ler o que os agentes de IA fizeram" no catálogo e no Gestor de Relatórios (teste em
  // migracao-0012.integracao.spec.ts).
  '0012_gestores_leem_os_agentes': '1ecaa4520012cd3a22cb775457cec4f43d545aa5ae61fd95608ab38d63001b88',
  // DEV-361, entrega 6: marca no consumo a pergunta de "Testar base" feita pela Upp. Teste em migracao-0019.integracao.spec.ts.
  '0019_testar_base_pela_upp': '0a0d3dc22b306c3b22711e0ab13163fd39b3013c45c12096f44ad8d90c3f5c59',
  // DEV-361, entrega 6: marca a conversa de teste aberta pela Upp. Teste em migracao-0020.integracao.spec.ts.
  '0020_conversa_de_teste_pela_upp': '24d318942e8e57d7fe9b1abd11ecc1515679b745de129afe43cb5a5ff928c56b',
  // Leitura de imagem com a chave da Upp (João, 21/12): limite diário de páginas por empresa e páginas no consumo. Teste em
  // migracao-0013.integracao.spec.ts.
  '0013_limite_da_leitura_por_ia': 'c3ecfcbf172becf294bc0e0238947fc5a03ac77afed473179ec805427f6e5319',
  // Frente T (DEV-364): tabela `checagens_conflito` (checagem de conflito entre regras ao publicar), com RLS, e `expurgar_vencidos` com o prazo dela.
  '0014_checagens_conflito': 'c15bd9da2684fac88606b8e4dc053faa562b787e1541270009a49cf9bfb645cb',
  // DEV-363: tabela `produtos_na_base` (onde ficam os produtos de cada empresa), vazia. Teste em rls-produtos-na-base.integracao.spec.ts.
  '0016_produtos_na_base': 'a7c49d164e0914285fd8e037ee37b88e8d4a650f5949cf269b749ab2619b13a0',
  // Frente D (PR D5, item I1): coluna `selos` em `agent_profiles` e, só dados, o Cartão e os selos da esteira nos 8 modelos publicados do catálogo (só
  // onde a descrição ainda é a da 0008). Teste em migracao-0017.integracao.spec.ts. Confira o número na hora do push: 0014 a 0016 têm dono.
  '0017_cartao_e_selos_do_catalogo': 'fc2b3ff7202fb376f1df50f58dc3a5743fc80c6769c73d67b73a082f74a1168b',
  // Frente D (PR D4): números do atendimento (3 tabelas com RLS) e `expurgar_vencidos` com o prazo delas; a habilidade nos dois
  // Gestores. Testes em migracao-0021.integracao.spec.ts e migracao-0021-dados.integracao.spec.ts.
  '0021_numeros_do_atendimento': 'b86cfc41f9180a8f21b04df9e8cbe18ac5b6ac0257f11bc2f6824eaf3114099f',
  // DEV-364: só dados. Exemplos dos objetivos do catálogo, onde ainda não há nenhum. Teste em migracao-0022.integracao.spec.ts. A 0021 é da
  // coleta dos números do atendimento.
  '0022_exemplos_dos_objetivos': 'f51c478d50abf93beccd42ef9141385cf4e12b0b5c0c280e973f2e0e67525de7',
  // DEV-364 (E4.2): só dados. Saudação e encerramento padrão dos dois Gestores, onde ainda for o texto de antes. Teste em migracao-0023.integracao.spec.ts.
  '0023_apresentacao_dos_gestores': 'bac2a187ee782f034e71e8e642e071937968b2f89ce7b7ee8f4ac90bf29eefdc',
  // DEV-364 (E4.8 e E4.9): coluna `quando_usar` em `agent_profiles` com os 21 textos aprovados, ações do Customer Success e IA padrão do Gestor
  // de Relatórios. Teste em migracao-0024.integracao.spec.ts.
  '0024_quando_usar_das_habilidades': '552c9c51662199ec8874573e73f143707400cd5a602dac5a80b8c43f8056baf6',
  // DEV-361 (E1.1): só dados. "Método" de SDR, Suporte e Recepcionista, onde está vazio. Teste em migracao-0025-metodo.integracao.spec.ts. A 0024 é das
  // habilidades.
  '0025_metodo_dos_agentes': 'f02440f37863d540a345ddb230da9afbea90bb8c101e05c2e72a82ae0fb09219',
};

describe('migrações congeladas', () => {
  it.each(Object.entries(CONGELADAS))('%s não foi editada', (nome, esperado) => {
    expect(resumo(nome), `${nome} foi editada: mudança de esquema vai numa migração nova (docs/migracoes.md)`).toBe(esperado);
  });

  it('toda migração da pasta está na lista (a nova entra aqui junto com ela)', () => {
    const pastas = readdirSync(pasta, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
    expect(pastas).toEqual(Object.keys(CONGELADAS).sort());
  });
});
