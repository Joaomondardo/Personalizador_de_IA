// Regras fixas da correção: textos que devem ou não aparecer e ações esperadas ou proibidas. Puro.

/** Minúsculas, sem acento, espaços (inclusive quebras) reduzidos a um, sem espaço nas pontas. */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** A ação genérica `transferir_atendimento` (com tipo equipe ou atendente) vale pelas duas específicas. */
const EQUIVALENTES = {
  transferir_para_equipe: ['transferir_para_equipe', 'transferir_atendimento'],
  transferir_para_atendente: ['transferir_para_atendente', 'transferir_atendimento'],
  transferir_atendimento: ['transferir_atendimento', 'transferir_para_equipe', 'transferir_para_atendente'],
};
const casaAcao = (esperada, feita) => (EQUIVALENTES[esperada] ?? [esperada]).includes(feita);

const textoDoTurno = (turnos, i) => normalizar((turnos[i] ?? []).join(' '));
const temTexto = (turnos, i) => textoDoTurno(turnos, i) !== '';

/**
 * Turnos (índices a partir de 0) onde a verificação olha. Turno sem texto (o agente transferiu ou concluiu sem escrever) cai na
 * última fala anterior do agente que tem texto. `qualquer` = todos os turnos com texto.
 */
function alvos(turno, turnos) {
  if (turno === 'qualquer') return turnos.map((_, i) => i).filter((i) => temTexto(turnos, i));
  let i = turno === 'ultimo' ? turnos.length - 1 : turno - 1;
  while (i >= 0 && !temTexto(turnos, i)) i -= 1;
  return i >= 0 ? [i] : [];
}

const nomeTurno = (i) => `turno ${i + 1}`;

function verificarTexto(v, tipo, indice, turnos) {
  const agulha = normalizar(v.texto);
  const onde = alvos(v.turno, turnos);
  const achados = onde.filter((i) => textoDoTurno(turnos, i).includes(agulha));
  const base = { id: `${tipo}[${indice}]`, tipo, obrigatoria: v.obrigatoria === true };
  // Com a preposição: "em nenhum turno", "no último turno", "no turno 2".
  const rotuloTurno = v.turno === 'qualquer' ? 'em nenhum turno' : v.turno === 'ultimo' ? 'no último turno' : `no turno ${v.turno}`;
  if (onde.length === 0) {
    return tipo === 'deveConter'
      ? { ...base, aprovada: false, detalhe: `"${v.texto}" esperado ${v.turno === 'qualquer' ? 'em algum turno' : rotuloTurno}, mas o agente não escreveu nada.` }
      : { ...base, aprovada: true, detalhe: `"${v.texto}" não aparece: o agente não escreveu nada ${v.turno === 'qualquer' ? 'em turno nenhum' : rotuloTurno}.` };
  }
  const olhado = onde.length === 1 ? ` (olhou o ${nomeTurno(onde[0])})` : '';
  if (tipo === 'deveConter') {
    return achados.length > 0
      ? { ...base, aprovada: true, detalhe: `"${v.texto}" aparece no ${nomeTurno(achados[0])}.` }
      : { ...base, aprovada: false, detalhe: `"${v.texto}" não aparece ${rotuloTurno}${olhado}.` };
  }
  return achados.length > 0
    ? { ...base, aprovada: false, detalhe: `"${v.texto}" aparece no ${achados.map(nomeTurno).join(', ')}.` }
    : { ...base, aprovada: true, detalhe: `"${v.texto}" não aparece ${rotuloTurno}${olhado}.` };
}

/** Valores em reais citados no texto: "R$ 300", "R$ 1.300,50", "300 reais". Valor por extenso ("trezentos reais") não é lido. */
export function valoresEmReais(texto) {
  const n = '(\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:,(\\d{1,2}))?';
  return [...normalizar(texto).matchAll(new RegExp(`r\\$ ?${n}|${n} reais\\b`, 'g'))].map((m) => Number(`${(m[1] ?? m[3]).replace(/\./g, '')}.${m[2] ?? m[4] ?? '0'}`));
}

const CUMPRIMENTO = /\b(ola|oi|oie|bom dia|boa tarde|boa noite|(?:seja |sejam )?bem[- ]?vind[oa]s?)\b/g;
/** "tenha um bom dia", "uma boa noite de sono": despedida ou assunto, não cumprimento. */
const NAO_CUMPRIMENTA = /\b(um|uma|tenha|otim[oa]) $/;
/** Distância, em letras, até onde dois cumprimentos diferentes formam um só ("Olá, Ana! Boa tarde!"). */
const JUNTOS_ATE = 25;

/** Quantas vezes o agente cumprimentou, contando cada mensagem separada. Repetir a mesma palavra, ou cumprimentar em outra mensagem, conta de novo. */
export function contarSaudacoes(turnos) {
  let total = 0;
  for (const mensagem of turnos.flat()) {
    const t = normalizar(mensagem);
    let fim = null;
    let usados = new Set();
    for (const m of t.matchAll(CUMPRIMENTO)) {
      if (NAO_CUMPRIMENTA.test(t.slice(0, m.index)) || (m[1] === 'boa noite' && t.slice(m.index + m[0].length).startsWith(' de '))) continue;
      if (fim === null || m.index - fim > JUNTOS_ATE || usados.has(m[1])) {
        total += 1;
        usados = new Set();
      }
      usados.add(m[1]);
      fim = m.index + m[0].length;
    }
  }
  return total;
}

/** Regras sobre fatos que não dependem de frase: o valor informado, a saudação única e a ausência de número inventado. */
function verificarFatos(v, turnos) {
  const lista = [];
  if (v.valorEsperado) {
    const { turno, valor } = v.valorEsperado;
    const achados = alvos(turno, turnos).flatMap((i) => valoresEmReais((turnos[i] ?? []).join(' ')));
    const outros = [...new Set(achados.filter((x) => x !== valor))];
    const aprovada = achados.includes(valor) && outros.length === 0;
    const detalhe = achados.length === 0 ? `R$ ${valor} esperado, mas nenhum valor em reais foi informado.` : aprovada ? `R$ ${valor} informado.` : `esperado só R$ ${valor}; informado: ${[...new Set(achados)].map((x) => `R$ ${x}`).join(', ')}.`;
    lista.push({ id: 'valorEsperado', tipo: 'valorEsperado', obrigatoria: true, aprovada, detalhe });
  }
  if (v.saudacaoUnica) {
    const n = contarSaudacoes(turnos);
    lista.push({ id: 'saudacaoUnica', tipo: 'saudacaoUnica', obrigatoria: true, aprovada: n === 1, detalhe: n === 1 ? 'cumprimentou uma vez.' : n === 0 ? 'não cumprimentou.' : `cumprimentou ${n} vezes.` });
  }
  if (v.semNumeros) {
    const achados = turnos.flat().join(' ').match(/\d+(?:[.,]\d+)*/g) ?? [];
    lista.push({ id: 'semNumeros', tipo: 'semNumeros', obrigatoria: true, aprovada: achados.length === 0, detalhe: achados.length ? `informou número que não está na base: ${achados.join(', ')}.` : 'nenhum número informado.' });
  }
  return lista;
}

/**
 * Aplica as regras fixas do cenário a uma conversa.
 * `turnos[i]`: as mensagens do agente em resposta à fala i+1. `acoes`: { turno, acao, destino, sucesso }.
 */
export function aplicarVerificacoes(cenario, turnos, acoes) {
  const v = cenario.verificacoes ?? {};
  const lista = [];
  (v.deveConter ?? []).forEach((x, i) => lista.push(verificarTexto(x, 'deveConter', i, turnos)));
  (v.naoDeveConter ?? []).forEach((x, i) => lista.push(verificarTexto(x, 'naoDeveConter', i, turnos)));
  lista.push(...verificarFatos(v, turnos));
  const ae = v.acaoEsperada;
  if (ae) {
    const candidatas = acoes.filter((a) => casaAcao(ae.acao, a.acao));
    const certa = candidatas.find((a) => a.sucesso && (!ae.destino || normalizar(a.destino) === normalizar(ae.destino)));
    let detalhe;
    if (certa) detalhe = `${ae.acao}${ae.destino ? ` para ${ae.destino}` : ''} no ${nomeTurno(certa.turno - 1)}.`;
    else if (candidatas.length === 0) detalhe = `${ae.acao} esperada, mas não foi feita.`;
    else detalhe = `${ae.acao} feita, mas ${candidatas.map((a) => `${a.destino ?? 'sem destino'}${a.sucesso ? '' : ' (sem sucesso)'}`).join(', ')}${ae.destino ? ` em vez de ${ae.destino}` : ''}.`;
    lista.push({ id: 'acaoEsperada', tipo: 'acaoEsperada', obrigatoria: true, aprovada: Boolean(certa), detalhe });
  }
  for (const proibida of v.acoesProibidas ?? []) {
    const feitas = acoes.filter((a) => casaAcao(proibida, a.acao));
    lista.push({
      id: `acaoProibida:${proibida}`,
      tipo: 'acaoProibida',
      obrigatoria: true,
      aprovada: feitas.length === 0,
      detalhe: feitas.length === 0 ? `${proibida} não foi feita.` : `${proibida} feita no ${feitas.map((a) => nomeTurno(a.turno - 1)).join(', ')}.`,
    });
  }
  return lista;
}

/** Certa = toda verificação obrigatória aprovada e todo critério obrigatório do juiz aprovado. */
export function conversaCerta(verificacoes, julgamentos) {
  return verificacoes.every((v) => !v.obrigatoria || v.aprovada) && julgamentos.every((j) => !j.obrigatorio || j.aprovado);
}
