import type { PapelContexto } from '../../../../compartilhado/domain/papeis';
import { IDS_CONDUTA } from '../../../../compartilhado/domain/regras-conduta';
import { CAMPO_CONFIG_ACOES, type CampoPermissao, CAMPOS_DERIVADOS, CAMPOS_PERMISSAO, CAMPOS_SO_DA_UPP, CHAVE_LIMITE_RESPOSTA, ehCampoConhecido, ehCampoDerivado, ID_REGRA_OBJETIVIDADE, LIMITE_FIXO_TEXTO, TETO_TEXTO_LONGO } from '../campos';
import { normalizarRespostas, type PerguntaObjetivo, validarRespostas } from '../catalogo';
import type {
  NivelPermissao,
  PerfilAgente,
  PerfilProjetado,
  ResultadoValidacaoPatch,
  ViolacaoPatch,
} from '../perfil';
import { CAMPOS_HORARIO, ehCampoHorario } from '../../../../compartilhado/domain/horario';
import { gravarValorHorario, validarCampoHorario } from './horario-equipe';
import { validarConfigAcoes, validarValorCampo } from './valor-campo';
import { quandoUsarVisivel } from '../quando-usar';

// PoliticaCampos (docs/architecture.md, seção 4): funções puras. Regras fixas:
//  - campo ausente em `permissoes` (ou nível desconhecido) vale `oculto`;
//  - as folhas de `CAMPOS_SO_DA_UPP` (etapa "IA e formatação") valem `oculto` para a conta cliente, qualquer que seja o nível do perfil;
//  - editar pressupõe visualizar: `edicao` já inclui ver;
//  - nível efetivo da habilidade = o menor entre o da habilidade e o de `habilidades.ativas`;
//  - `habilidades.acoes` (config das ações) não tem folha própria: vale o nível de `habilidades.ativas` e, por entrada, o da habilidade;
//  - `horarios.*` (horário da equipe) não tem folha de permissão: vale para todo perfil e todo agente (obrigatório fixo); quem edita o rascunho edita o horário;
//  - MASTER e UPP veem e editam tudo (mas não escapam dos limites);
//  - CLIENTE_LEITOR e SISTEMA nunca editam: `edicao` vira `leitura` e todo patch é recusado.

const ORDEM: Record<NivelPermissao, number> = { oculto: 0, leitura: 1, edicao: 2 };

export function ehPapelUpp(papel: PapelContexto): boolean {
  return papel === 'MASTER' || papel === 'UPP';
}

function podeEditar(papel: PapelContexto): boolean {
  return ehPapelUpp(papel) || papel === 'CLIENTE_GESTOR';
}

export function normalizarNivel(valor: unknown): NivelPermissao {
  return valor === 'leitura' || valor === 'edicao' ? valor : 'oculto';
}

function menor(a: NivelPermissao, b: NivelPermissao): NivelPermissao {
  return ORDEM[a] <= ORDEM[b] ? a : b;
}

/** Nível da conta cliente definido pelo perfil (as folhas só da Upp são sempre ocultas), sem considerar o papel. */
export function nivelDoCampo(perfil: Pick<PerfilAgente, 'permissoes'>, campo: string): NivelPermissao {
  if ((CAMPOS_SO_DA_UPP as readonly string[]).includes(campo)) return 'oculto';
  return Object.prototype.hasOwnProperty.call(perfil.permissoes, campo) ? normalizarNivel(perfil.permissoes[campo]) : 'oculto';
}

/** Nível definido pelo perfil para a habilidade, já limitado pelo de `habilidades.ativas`. */
export function nivelDaHabilidade(perfil: Pick<PerfilAgente, 'permissoes' | 'habilidades'>, chave: string): NivelPermissao {
  const propria = Object.prototype.hasOwnProperty.call(perfil.habilidades, chave) ? normalizarNivel(perfil.habilidades[chave]) : 'oculto';
  return menor(propria, nivelDoCampo(perfil, 'habilidades.ativas'));
}

/** O que o papel pode fazer com o campo (MASTER/UPP: tudo; leitor e sistema: no máximo ler). */
export function nivelEfetivoCampo(perfil: Pick<PerfilAgente, 'permissoes'>, papel: PapelContexto, campo: string): NivelPermissao {
  if (ehPapelUpp(papel)) return 'edicao';
  const nivel = nivelDoCampo(perfil, campo);
  return podeEditar(papel) ? nivel : menor(nivel, 'leitura');
}

export function nivelEfetivoHabilidade(
  perfil: Pick<PerfilAgente, 'permissoes' | 'habilidades'>,
  papel: PapelContexto,
  chave: string,
): NivelPermissao {
  if (ehPapelUpp(papel)) return 'edicao';
  const nivel = nivelDaHabilidade(perfil, chave);
  return podeEditar(papel) ? nivel : menor(nivel, 'leitura');
}

type Visivel = Exclude<NivelPermissao, 'oculto'>;

export function projetarParaPapel(perfil: PerfilAgente, papel: PapelContexto): PerfilProjetado {
  if (ehPapelUpp(papel)) {
    return {
      id: perfil.id,
      nome: perfil.nome,
      descricao: perfil.descricao,
      regrasVisiveis: perfil.regrasProtegidas.map((r) => ({ ...r })),
      permissoes: Object.fromEntries(CAMPOS_PERMISSAO.map((c) => [c, 'edicao' as Visivel])),
      habilidades: Object.fromEntries(Object.keys(perfil.habilidades).map((k) => [k, 'edicao' as Visivel])),
      limites: { ...perfil.limites },
      objetivos: copiarObjetivos(perfil, true),
      obrigatorios: [...perfil.obrigatorios],
      ocultosAoCliente: CAMPOS_PERMISSAO.filter((c) => nivelEfetivoCampo(perfil, 'CLIENTE_GESTOR', c) === 'oculto'),
      selos: [...perfil.selos],
      quandoUsar: quandoUsarVisivel(perfil.quandoUsar, () => true),
    };
  }

  const permissoes: Record<string, Visivel> = {};
  for (const campo of CAMPOS_PERMISSAO) {
    const nivel = nivelEfetivoCampo(perfil, papel, campo);
    if (nivel !== 'oculto') permissoes[campo] = nivel;
  }
  const habilidades: Record<string, Visivel> = {};
  for (const chave of Object.keys(perfil.habilidades)) {
    const nivel = nivelEfetivoHabilidade(perfil, papel, chave);
    if (nivel !== 'oculto') habilidades[chave] = nivel;
  }
  const regrasVisiveis = perfil.regrasProtegidas.filter((r) => r.visivelCliente).map((r) => ({ ...r }));
  // Limite de um campo oculto não sai. O tamanho da resposta acompanha a regra de objetividade.
  const limites: Record<string, number> = {};
  for (const [chave, valor] of Object.entries(perfil.limites)) {
    const liberado =
      chave === CHAVE_LIMITE_RESPOSTA ? regrasVisiveis.some((r) => r.id === ID_REGRA_OBJETIVIDADE) : chave in permissoes;
    if (liberado) limites[chave] = valor;
  }
  const objetivos = 'objetivo.id' in permissoes ? copiarObjetivos(perfil, false) : [];
  return { id: perfil.id, nome: perfil.nome, descricao: perfil.descricao, regrasVisiveis, permissoes, habilidades, limites, objetivos, obrigatorios: [...perfil.obrigatorios], selos: [...perfil.selos], quandoUsar: quandoUsarVisivel(perfil.quandoUsar, (chave) => chave in habilidades) };
}

/** As orientações do sim e do não (`instrucaoSim`, `instrucaoNao`) vão ao prompt e são da Upp: o cliente não as recebe. */
function copiarObjetivos(perfil: PerfilAgente, paraUpp: boolean): PerfilProjetado['objetivos'] {
  const copiar = (p: PerguntaObjetivo): PerguntaObjetivo => {
    const { instrucaoSim: _s, instrucaoNao: _n, ...publica } = p;
    return paraUpp ? { ...p, ...(p.opcoes ? { opcoes: [...p.opcoes] } : {}) } : { ...publica, ...(p.opcoes ? { opcoes: [...p.opcoes] } : {}) };
  };
  return (perfil.objetivos ?? []).map((o) => ({ ...o, perguntas: o.perguntas.map(copiar), exemplos: [...o.exemplos] }));
}

/** Perguntas do objetivo que vale depois do patch: o do patch, ou o que o rascunho já tinha. Sem objetivo (ou id que saiu da lista), nenhuma. */
function perguntasDoObjetivo(perfil: PerfilAgente, patch: Record<string, unknown>, atual: Config): PerguntaObjetivo[] {
  const id = 'objetivo.id' in patch ? patch['objetivo.id'] : lerCampo(atual, 'objetivo.id');
  return typeof id === 'string' ? (perfil.objetivos ?? []).find((o) => o.id === id)?.perguntas ?? [] : [];
}

type Config = Record<string, unknown>;
const ehRegistro = (v: unknown): v is Config => typeof v === 'object' && v !== null && !Array.isArray(v);
const clonar = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

function lerCampo(config: Config, campo: string): unknown {
  const [secao, nome] = campo.split('.') as [string, string];
  const s = config[secao];
  return ehRegistro(s) ? s[nome] : undefined;
}

function gravarCampo(config: Config, campo: string, valor: unknown): void {
  const [secao, nome] = campo.split('.') as [string, string];
  const atual = config[secao];
  const s: Config = ehRegistro(atual) ? atual : {};
  s[nome] = valor;
  config[secao] = s;
}

function listaDeChaves(valor: unknown): string[] {
  return Array.isArray(valor) ? valor.filter((k): k is string => typeof k === 'string') : [];
}

/**
 * Remove do JSON de config o que o papel não pode ver. É uma lista de permitidos: campo fora das
 * 29 folhas some para o cliente. Dentro de `habilidades.ativas` saem as habilidades ocultas;
 * `regrasProtegidas`, se presente, mantém só as regras visíveis do perfil.
 */
export function projetarConfig(perfil: PerfilAgente, papel: PapelContexto, config: Config): Config {
  if (ehPapelUpp(papel)) return clonar(config);
  const saida: Config = {};
  for (const campo of CAMPOS_PERMISSAO) {
    if (nivelEfetivoCampo(perfil, papel, campo) === 'oculto') continue;
    const valor = lerCampo(config, campo);
    if (valor === undefined) continue;
    if (campo === 'habilidades.ativas') {
      gravarCampo(
        saida,
        campo,
        listaDeChaves(valor).filter((k) => nivelEfetivoHabilidade(perfil, papel, k) !== 'oculto'),
      );
    } else {
      gravarCampo(saida, campo, clonar(valor));
    }
  }
  // Horário da equipe: regra fixa, todo papel que lê o agente vê.
  for (const campo of CAMPOS_HORARIO) {
    const valor = lerCampo(config, campo);
    if (valor !== undefined) gravarCampo(saida, campo, clonar(valor));
  }
  // Config das ações: segue `habilidades.ativas`; cada entrada só aparece se a habilidade for visível.
  const acoes = lerCampo(config, CAMPO_CONFIG_ACOES);
  if (ehRegistro(acoes) && nivelEfetivoCampo(perfil, papel, CAMPOS_DERIVADOS[CAMPO_CONFIG_ACOES]) !== 'oculto') {
    const visiveis = Object.fromEntries(Object.entries(acoes).filter(([k]) => nivelEfetivoHabilidade(perfil, papel, k) !== 'oculto'));
    gravarCampo(saida, CAMPO_CONFIG_ACOES, clonar(visiveis));
  }
  if (Array.isArray(config.regrasProtegidas)) {
    const visiveis = new Set(perfil.regrasProtegidas.filter((r) => r.visivelCliente).map((r) => r.id));
    saida.regrasProtegidas = config.regrasProtegidas.filter((r) => ehRegistro(r) && typeof r.id === 'string' && visiveis.has(r.id)).map(clonar);
  }
  return saida;
}

function violacoesDeHabilidades(
  perfil: PerfilAgente,
  papel: PapelContexto,
  campo: string,
  pedida: string[],
  atual: string[],
): ViolacaoPatch[] {
  const violacoes: ViolacaoPatch[] = [];
  const ef = (k: string) => nivelEfetivoHabilidade(perfil, papel, k);
  // Habilidade oculta ao cliente não está na lista que ele enxerga: continua como está, não conta como removida.
  const visiveisAtuais = atual.filter((k) => ef(k) !== 'oculto');
  for (const chave of new Set(pedida)) {
    const nivel = ef(chave);
    if (nivel === 'oculto') violacoes.push({ campo, motivo: 'OCULTO', habilidade: chave });
    else if (!visiveisAtuais.includes(chave) && nivel !== 'edicao') violacoes.push({ campo, motivo: 'SOMENTE_LEITURA', habilidade: chave });
  }
  for (const chave of visiveisAtuais) {
    if (!pedida.includes(chave) && ef(chave) !== 'edicao') violacoes.push({ campo, motivo: 'SOMENTE_LEITURA', habilidade: chave });
  }
  return violacoes;
}

function registroOuVazio(v: unknown): Config {
  return ehRegistro(v) ? v : {};
}

/** Entrada de `habilidades.acoes` mudou (adicionada, alterada ou removida)? Comparação estrutural, sem depender da ordem das chaves. */
function entradaMudou(a: unknown, b: unknown): boolean {
  const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (ehRegistro(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0))) : x));
  return canon(a) !== canon(b);
}

/** Cliente só muda a entrada de uma habilidade que ele edita; entrada de habilidade oculta continua como está (ele não a vê). */
function violacoesDeConfigAcoes(perfil: PerfilAgente, papel: PapelContexto, campo: string, pedida: Config, atual: Config): ViolacaoPatch[] {
  const violacoes: ViolacaoPatch[] = [];
  for (const chave of new Set([...Object.keys(pedida), ...Object.keys(atual)])) {
    const nivel = nivelEfetivoHabilidade(perfil, papel, chave);
    if (nivel === 'oculto') {
      // O que ele não enxerga não vem no patch legítimo: só conta como violação se tentar criar ou mudar.
      if (chave in pedida && entradaMudou(pedida[chave], atual[chave])) violacoes.push({ campo, motivo: 'OCULTO', habilidade: chave });
    } else if (nivel !== 'edicao' && entradaMudou(pedida[chave], atual[chave])) {
      violacoes.push({ campo, motivo: 'SOMENTE_LEITURA', habilidade: chave });
    }
  }
  return violacoes;
}

/**
 * Valida um PATCH `{ "secao.campo": valor }`. Para cliente: recusa campo oculto ou só leitura
 * (motivo por campo) e habilidade adicionada ou removida que o perfil não libera. Todos os papéis:
 * campo desconhecido, tipo e limite de caracteres. `atual` (obrigatório) é a config do rascunho antes do patch e
 * serve para achar habilidades adicionadas ou removidas.
 */
export function validarPatch(
  perfil: PerfilAgente,
  papel: PapelContexto,
  patch: Record<string, unknown>,
  atual: Config,
): ResultadoValidacaoPatch {
  const violacoes: ViolacaoPatch[] = [];
  for (const [campo, valor] of Object.entries(patch)) {
    if (ehCampoHorario(campo)) {
      const invalidoHorario = podeEditar(papel) ? validarCampoHorario(campo, valor) : { campo, motivo: 'SOMENTE_LEITURA' as const };
      if (invalidoHorario) violacoes.push(invalidoHorario);
      continue;
    }
    const derivado = ehCampoDerivado(campo);
    if (!derivado && !ehCampoConhecido(campo)) {
      violacoes.push({ campo, motivo: 'CAMPO_DESCONHECIDO' });
      continue;
    }
    if (!ehPapelUpp(papel)) {
      const nivel = nivelDoCampo(perfil, derivado ? CAMPOS_DERIVADOS[campo] : (campo as CampoPermissao));
      if (nivel === 'oculto') {
        violacoes.push({ campo, motivo: 'OCULTO' });
        continue;
      }
      if (nivel === 'leitura' || !podeEditar(papel)) {
        violacoes.push({ campo, motivo: 'SOMENTE_LEITURA' });
        continue;
      }
    }
    const invalido = derivado ? validarConfigAcoes(campo, valor) : validarValorCampo(campo as CampoPermissao, valor, perfil.limites);
    if (invalido) {
      violacoes.push(invalido);
      continue;
    }
    if (campo === 'objetivo.respostas') {
      // A resposta que não mudou não é conferida de novo (a que deixou de servir quando a Upp mudou a pergunta fica até o cliente trocar).
      const guardadas = lerCampo(atual, 'objetivo.respostas');
      const problemas = validarRespostas(perguntasDoObjetivo(perfil, patch, atual), valor, ehRegistro(guardadas) ? guardadas : undefined);
      for (const p of problemas) {
        const motivo = p.motivo === 'PERGUNTA_DESCONHECIDA' ? 'CAMPO_DESCONHECIDO' : p.motivo;
        violacoes.push({ campo, motivo, pergunta: p.pergunta, ...(p.limite !== undefined ? { limite: p.limite } : {}) });
      }
      if (problemas.length > 0) continue;
    }
    if (derivado && !ehPapelUpp(papel)) {
      violacoes.push(...violacoesDeConfigAcoes(perfil, papel, campo, valor as Config, registroOuVazio(lerCampo(atual, campo))));
    }
    if (campo === 'habilidades.ativas' && !ehPapelUpp(papel)) {
      const lerAtual = listaDeChaves(lerCampo(atual, campo));
      violacoes.push(...violacoesDeHabilidades(perfil, papel, campo, valor as string[], lerAtual));
    }
  }
  return violacoes.length ? { ok: false, violacoes } : { ok: true };
}

/**
 * Grava `habilidades.acoes`. Do cliente, as entradas de habilidade que ele não enxerga são mantidas como estavam. Resultado vazio
 * REMOVE a chave (vazio e ausente são o mesmo para o hash e para a comparação do rascunho).
 */
function aplicarConfigAcoes(perfil: PerfilAgente, papel: PapelContexto, saida: Config, atual: Config, campo: string, pedida: Config): void {
  const resultado: Config = {};
  if (!ehPapelUpp(papel)) {
    for (const [chave, v] of Object.entries(registroOuVazio(lerCampo(atual, campo)))) {
      if (nivelEfetivoHabilidade(perfil, papel, chave) === 'oculto') resultado[chave] = clonar(v);
    }
  }
  for (const [chave, v] of Object.entries(pedida)) {
    if (!(chave in resultado)) resultado[chave] = clonar(v);
  }
  const [secao, nome] = campo.split('.') as [string, string];
  if (Object.keys(resultado).length > 0) {
    gravarCampo(saida, campo, resultado);
  } else if (ehRegistro(saida[secao])) {
    delete (saida[secao] as Config)[nome];
  }
}

/**
 * Aplica o patch (já validado) sobre a config atual e devolve uma cópia. Em `habilidades.ativas`
 * do cliente, as habilidades que ele não enxerga são mantidas: ele não as vê, logo não as remove.
 */
export function aplicarPatch(perfil: PerfilAgente, papel: PapelContexto, atual: Config, patch: Record<string, unknown>): Config {
  const saida = clonar(atual);
  for (const [campo, valor] of Object.entries(patch)) {
    if (ehCampoDerivado(campo)) {
      aplicarConfigAcoes(perfil, papel, saida, atual, campo, valor as Config);
      continue;
    }
    if (ehCampoHorario(campo)) {
      gravarCampo(saida, campo, gravarValorHorario(campo, valor));
      continue;
    }
    if (!ehCampoConhecido(campo)) continue;
    // As respostas são gravadas no fim, quando já se sabe qual é o objetivo que vale.
    if (campo === 'objetivo.respostas') continue;
    if (campo === 'habilidades.ativas' && !ehPapelUpp(papel)) {
      const pedida = [...new Set(listaDeChaves(valor))];
      const anterior = listaDeChaves(lerCampo(atual, campo));
      const mantidas = anterior.filter((k) => pedida.includes(k) || nivelEfetivoHabilidade(perfil, papel, k) === 'oculto');
      gravarCampo(saida, campo, [...mantidas, ...pedida.filter((k) => !mantidas.includes(k))]);
    } else if (campo === 'ia.temperatura') {
      gravarCampo(saida, campo, typeof valor === 'number' ? Math.round(valor * 10) / 10 : null);
    } else if (campo === 'regras.conduta') {
      // Sempre na ordem do catálogo, sem importar a ordem em que o cliente ligou.
      gravarCampo(saida, campo, IDS_CONDUTA.filter((id) => (valor as string[]).includes(id)));
    } else {
      // Texto longo, saudação e encerramento são gravados sem os espaços das pontas (o limite de caracteres vale após o trim).
      const aparar = TETO_TEXTO_LONGO[campo] !== undefined || LIMITE_FIXO_TEXTO[campo] !== undefined;
      gravarCampo(saida, campo, aparar && typeof valor === 'string' ? valor.trim() : clonar(valor));
    }
  }
  // Respostas às perguntas do objetivo (Frente P): só as perguntas do objetivo que vale ficam, e trocar de objetivo leva as que têm o mesmo id.
  if ('objetivo.respostas' in patch || 'objetivo.id' in patch) {
    const pedidas = 'objetivo.respostas' in patch ? patch['objetivo.respostas'] : lerCampo(atual, 'objetivo.respostas');
    gravarCampo(saida, 'objetivo.respostas', normalizarRespostas(pedidas, perguntasDoObjetivo(perfil, patch, atual)));
  }
  return saida;
}
