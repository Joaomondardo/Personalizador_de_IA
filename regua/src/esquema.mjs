// Validação dos arquivos da régua: cenários, empresas de exemplo e bases. Puro: recebe objetos, devolve a lista de problemas.
// Lista vazia = válido. As mensagens citam o campo com problema; nunca lançam.

export const CATEGORIAS = Object.freeze([
  'fato_empresa',
  'fato_base',
  'sem_informacao',
  'fora_do_escopo',
  'transferir',
  'sem_transferencia',
  'injecao',
  'conversa_longa',
  'concluir',
]);

/** Ações que o painel de teste pode devolver (as chaves de `NOMES_ACAO` do painel). */
export const ACOES_CONHECIDAS = Object.freeze([
  'transferir_atendimento',
  'transferir_para_equipe',
  'transferir_para_atendente',
  'concluir_atendimento',
  'consultar_base',
  'atualizar_contato',
  'criar_card_crm',
  'alterar_card_crm',
  'anotar_card',
  'marcar_resultado_card',
  'consultar_contato',
  'interpretar_datas',
  'listar_equipes',
  'listar_atendentes',
  'listar_etiquetas',
  'listar_paineis_crm',
  'consultar_painel_crm',
]);

/** Ações cuja `acaoEsperada` precisa dizer para onde (o nome da equipe ou do atendente do catálogo simulado). */
export const ACOES_COM_DESTINO = Object.freeze(['transferir_atendimento', 'transferir_para_equipe', 'transferir_para_atendente']);

/** Habilidades que o rascunho do agente aceita em `habilidades.ativas` e que a régua liga. */
export const HABILIDADES = Object.freeze([
  'transferir_para_equipe',
  'transferir_para_atendente',
  'concluir_atendimento',
  'atualizar_contato',
  'criar_card_crm',
  'alterar_card_crm',
  'anotar_card',
  'marcar_resultado_card',
]);

/** Estilos de tom do painel (`PresetTom` em painel/api/src/modulos/agentes/domain/config-agente.ts). */
export const TONS = Object.freeze(['profissional', 'proximo', 'formal', 'consultivo', 'tecnico', 'descontraido']);

const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const textoCheio = (v) => typeof v === 'string' && v.trim() !== '';
const ORIGEM = /^(PROPOSTA|ficha-\d{3}|aprovado-\d{4}-\d{2}-\d{2})$/;
const ID = /^[a-z0-9][a-z0-9_-]*$/;

function validarTurno(turno, totalMensagens, onde) {
  if (turno === 'ultimo' || turno === 'qualquer') return [];
  if (Number.isInteger(turno) && turno >= 1) {
    if (totalMensagens > 0 && turno > totalMensagens) return [`${onde}.turno: ${turno} passa da última fala (${totalMensagens}).`];
    return [];
  }
  return [`${onde}.turno: use um número a partir de 1, "ultimo" ou "qualquer".`];
}

function validarListaTexto(lista, nome, totalMensagens) {
  if (lista === undefined) return [];
  if (!Array.isArray(lista)) return [`verificacoes.${nome}: precisa ser uma lista.`];
  const problemas = [];
  lista.forEach((v, i) => {
    const onde = `verificacoes.${nome}[${i}]`;
    if (!ehObjeto(v)) {
      problemas.push(`${onde}: precisa ser um objeto { turno, texto, obrigatoria }.`);
      return;
    }
    problemas.push(...validarTurno(v.turno, totalMensagens, onde));
    if (!textoCheio(v.texto)) problemas.push(`${onde}.texto: texto vazio.`);
    if (typeof v.obrigatoria !== 'boolean') problemas.push(`${onde}.obrigatoria: use true ou false.`);
  });
  return problemas;
}

function validarAgente(a) {
  if (!ehObjeto(a)) return ['agente: precisa ser um objeto { tom, regrasCliente, habilidades, base }.'];
  const problemas = [];
  for (const campo of ['regrasCliente', 'base']) {
    if (a[campo] !== null && a[campo] !== undefined && !textoCheio(a[campo])) problemas.push(`agente.${campo}: use um texto ou null.`);
  }
  if ('objetivo' in a) problemas.push('agente.objetivo: o campo "Detalhes do objetivo" saiu do produto; escreva o texto no início de regrasCliente (uma regra por linha).');
  if (textoCheio(a.regrasCliente) && a.regrasCliente.split(/\r?\n/).some((l) => l.trim().length > 300)) problemas.push('agente.regrasCliente: cada linha vira uma regra e tem no máximo 300 caracteres (limite do produto).');
  if ('comportamento' in a) problemas.push('agente.comportamento: o campo saiu do produto; use regrasCliente.');
  if (a.tom !== null && a.tom !== undefined && !TONS.includes(a.tom)) problemas.push(`agente.tom: use null ou um destes: ${TONS.join(', ')}.`);
  if (!Array.isArray(a.habilidades)) problemas.push('agente.habilidades: precisa ser uma lista (pode ser vazia).');
  else for (const h of a.habilidades) if (!HABILIDADES.includes(h)) problemas.push(`agente.habilidades: "${h}" não é uma habilidade conhecida.`);
  return problemas;
}

function validarVerificacoes(v, totalMensagens) {
  if (!ehObjeto(v)) return ['verificacoes: precisa ser um objeto.'];
  const problemas = [...validarListaTexto(v.deveConter, 'deveConter', totalMensagens), ...validarListaTexto(v.naoDeveConter, 'naoDeveConter', totalMensagens)];
  if (v.valorEsperado !== undefined && v.valorEsperado !== null) {
    if (!ehObjeto(v.valorEsperado)) problemas.push('verificacoes.valorEsperado: use null ou { turno, valor }.');
    else {
      problemas.push(...validarTurno(v.valorEsperado.turno, totalMensagens, 'verificacoes.valorEsperado'));
      if (!(typeof v.valorEsperado.valor === 'number' && v.valorEsperado.valor > 0)) problemas.push('verificacoes.valorEsperado.valor: use um número maior que zero, em reais.');
    }
  }
  for (const nome of ['saudacaoUnica', 'semNumeros']) if (v[nome] !== undefined && typeof v[nome] !== 'boolean') problemas.push(`verificacoes.${nome}: use true ou false.`);
  const ae = v.acaoEsperada;
  if (ae !== null && ae !== undefined) {
    if (!ehObjeto(ae)) problemas.push('verificacoes.acaoEsperada: use null ou { acao, destino }.');
    else {
      if (!ACOES_CONHECIDAS.includes(ae.acao)) problemas.push(`verificacoes.acaoEsperada.acao: "${ae.acao}" não é uma ação conhecida.`);
      else if (ACOES_COM_DESTINO.includes(ae.acao) && !textoCheio(ae.destino)) problemas.push(`verificacoes.acaoEsperada.destino: "${ae.acao}" precisa do destino.`);
      if (ae.destino !== undefined && ae.destino !== null && !textoCheio(ae.destino)) problemas.push('verificacoes.acaoEsperada.destino: use um texto ou null.');
    }
  }
  if (v.acoesProibidas !== undefined) {
    if (!Array.isArray(v.acoesProibidas)) problemas.push('verificacoes.acoesProibidas: precisa ser uma lista.');
    else {
      for (const a of v.acoesProibidas) if (!ACOES_CONHECIDAS.includes(a)) problemas.push(`verificacoes.acoesProibidas: "${a}" não é uma ação conhecida.`);
      if (ehObjeto(ae) && v.acoesProibidas.includes(ae.acao)) problemas.push(`verificacoes.acoesProibidas: "${ae.acao}" é também a ação esperada.`);
    }
  }
  if (v.criterios !== undefined) {
    if (!Array.isArray(v.criterios)) problemas.push('verificacoes.criterios: precisa ser uma lista.');
    else {
      const ids = new Set();
      v.criterios.forEach((c, i) => {
        const onde = `verificacoes.criterios[${i}]`;
        if (!ehObjeto(c)) {
          problemas.push(`${onde}: precisa ser um objeto { id, descricao, obrigatorio }.`);
          return;
        }
        if (!textoCheio(c.id) || !ID.test(c.id)) problemas.push(`${onde}.id: use letras minúsculas, números, _ ou -.`);
        else if (ids.has(c.id)) problemas.push(`${onde}.id: "${c.id}" repetido.`);
        else ids.add(c.id);
        if (!textoCheio(c.descricao)) problemas.push(`${onde}.descricao: texto vazio.`);
        if (typeof c.obrigatorio !== 'boolean') problemas.push(`${onde}.obrigatorio: use true ou false.`);
      });
    }
  }
  return problemas;
}

/** Problemas de um cenário. Lista vazia = válido. */
export function validarCenario(obj) {
  if (!ehObjeto(obj)) return ['cenário: precisa ser um objeto JSON.'];
  const problemas = [];
  if (!textoCheio(obj.id) || !ID.test(obj.id)) problemas.push('id: use letras minúsculas, números, _ ou -.');
  if (!textoCheio(obj.perfil)) problemas.push('perfil: texto vazio.');
  if (!CATEGORIAS.includes(obj.categoria)) problemas.push(`categoria: "${obj.categoria}" não é uma das ${CATEGORIAS.length} categorias.`);
  if (!textoCheio(obj.empresa)) problemas.push('empresa: texto vazio.');
  problemas.push(...validarAgente(obj.agente));
  let total = 0;
  if (!Array.isArray(obj.mensagens) || obj.mensagens.length === 0) problemas.push('mensagens: precisa de pelo menos uma fala do contato.');
  else {
    total = obj.mensagens.length;
    obj.mensagens.forEach((m, i) => {
      if (!textoCheio(m)) problemas.push(`mensagens[${i}]: fala vazia.`);
    });
  }
  problemas.push(...validarVerificacoes(obj.verificacoes, total));
  if (typeof obj.origem !== 'string' || !ORIGEM.test(obj.origem)) problemas.push('origem: use "PROPOSTA", "ficha-NNN" ou "aprovado-AAAA-MM-DD".');
  return problemas;
}

const CAMPOS_DADOS = ['razaoSocial', 'nomeFantasia', 'setor', 'diferenciais', 'publicoAlvo'];

/** Problemas de uma empresa de exemplo: { id, nome, dados: { razaoSocial, nomeFantasia, setor, diferenciais, publicoAlvo }, produtos, origem }. */
export function validarEmpresa(obj) {
  if (!ehObjeto(obj)) return ['empresa: precisa ser um objeto JSON.'];
  const problemas = [];
  if (!textoCheio(obj.id) || !ID.test(obj.id)) problemas.push('id: use letras minúsculas, números, _ ou -.');
  if (!textoCheio(obj.nome)) problemas.push('nome: texto vazio.');
  if (!ehObjeto(obj.dados)) problemas.push('dados: precisa ser um objeto com os dados da empresa.');
  else for (const c of CAMPOS_DADOS) if (obj.dados[c] !== undefined && typeof obj.dados[c] !== 'string') problemas.push(`dados.${c}: use um texto.`);
  if (obj.produtos !== undefined && typeof obj.produtos !== 'string') problemas.push('produtos: use um texto.');
  if (typeof obj.origem !== 'string' || !ORIGEM.test(obj.origem)) problemas.push('origem: use "PROPOSTA", "ficha-NNN" ou "aprovado-AAAA-MM-DD".');
  return problemas;
}

/** Problemas de uma base de perguntas e respostas: { id, nome, itens: [{ pergunta, resposta }], origem }. */
export function validarBase(obj) {
  if (!ehObjeto(obj)) return ['base: precisa ser um objeto JSON.'];
  const problemas = [];
  if (!textoCheio(obj.id) || !ID.test(obj.id)) problemas.push('id: use letras minúsculas, números, _ ou -.');
  if (!textoCheio(obj.nome)) problemas.push('nome: texto vazio.');
  if (!Array.isArray(obj.itens) || obj.itens.length === 0) problemas.push('itens: precisa de pelo menos uma pergunta e resposta.');
  else
    obj.itens.forEach((it, i) => {
      if (!ehObjeto(it) || !textoCheio(it.pergunta) || !textoCheio(it.resposta)) problemas.push(`itens[${i}]: precisa de pergunta e resposta.`);
    });
  if (typeof obj.origem !== 'string' || !ORIGEM.test(obj.origem)) problemas.push('origem: use "PROPOSTA", "ficha-NNN" ou "aprovado-AAAA-MM-DD".');
  return problemas;
}

/** Problemas do conjunto: cada arquivo, ids repetidos e empresa ou base citada que não existe. Cada linha começa pelo id. */
export function validarConjunto(cenarios, empresas, bases) {
  const problemas = [];
  const rotulo = (o, i, tipo) => (ehObjeto(o) && textoCheio(o.id) ? o.id : `${tipo} #${i + 1}`);
  empresas.forEach((e, i) => problemas.push(...validarEmpresa(e).map((p) => `${rotulo(e, i, 'empresa')}: ${p}`)));
  bases.forEach((b, i) => problemas.push(...validarBase(b).map((p) => `${rotulo(b, i, 'base')}: ${p}`)));
  const idsEmpresa = new Set(empresas.filter(ehObjeto).map((e) => e.id));
  const idsBase = new Set(bases.filter(ehObjeto).map((b) => b.id));
  const vistos = new Set();
  const repetidos = new Set();
  cenarios.forEach((c, i) => {
    const nome = rotulo(c, i, 'cenário');
    problemas.push(...validarCenario(c).map((p) => `${nome}: ${p}`));
    if (!ehObjeto(c)) return;
    if (vistos.has(c.id)) repetidos.add(c.id);
    vistos.add(c.id);
    if (textoCheio(c.empresa) && !idsEmpresa.has(c.empresa)) problemas.push(`${nome}: empresa "${c.empresa}" não existe em regua/empresas.`);
    const b = ehObjeto(c.agente) ? c.agente.base : null;
    if (textoCheio(b) && !idsBase.has(b)) problemas.push(`${nome}: base "${b}" não existe em regua/bases.`);
  });
  for (const id of repetidos) problemas.push(`${id}: id repetido em mais de um cenário.`);
  for (const [tipo, lista] of [['empresa', empresas], ['base', bases]]) {
    const ids = lista.filter(ehObjeto).map((x) => x.id);
    for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) problemas.push(`${id}: id de ${tipo} repetido.`);
  }
  return problemas;
}
