// Regras puras do rascunho e da publicação dos dados da empresa (DEV-364, EMP-2 e EMP-3; decisões do João, 18/12).
import { createHash } from 'node:crypto';
import { ErroValidacao, type ProblemaCampo } from '../../../../compartilhado/domain/erros';
import { canaisCanonico, canaisVazios, conferirCanais, type CanaisEmpresa, type EntradaCanais } from '../../../../compartilhado/domain/canais-empresa';
import { horarioCanonico, normalizarHorario, problemasDoHorario, type HorarioEmpresa } from '../../../../compartilhado/domain/horario-empresa';
import { CAMPOS_DADOS_EMPRESA_V2, LIMITES_DADOS_EMPRESA, type DadosEmpresa } from '../dados-empresa';
import { conferirCnpj } from './cnpj';

const OBRIGATORIO = 'Campo obrigatório.';
const CNPJ_INVALIDO = 'CNPJ inválido. Confira os 14 caracteres e os dígitos verificadores.';
const NOME_MINIMO = 2;
const NOME_MAXIMO = 120;

/**
 * Hash dos seis campos, sempre na mesma ordem (não depende da ordem das chaves do objeto). O horário só entra quando informado: assim o
 * hash de quem não tem horário é o mesmo de antes da Frente H (versões e rascunhos antigos não parecem "alterados"). Os canais de contato
 * (item 2) seguem a mesma regra: só entram quando há algum.
 */
export function hashDadosEmpresa(dados: Omit<DadosEmpresa, 'horario' | 'canais'> & { horario?: HorarioEmpresa | null; canais?: CanaisEmpresa | null }): string {
  const pares: unknown[] = CAMPOS_DADOS_EMPRESA_V2.map((c) => [c, dados[c] ?? '']);
  if (dados.horario) pares.push(['horario', horarioCanonico(dados.horario)]);
  if (!canaisVazios(dados.canais ?? null)) pares.push(['canais', canaisCanonico(dados.canais ?? null)]);
  const canonico = JSON.stringify(pares);
  return createHash('sha256').update(canonico, 'utf8').digest('hex');
}

/**
 * Prepara um patch parcial do rascunho. O rascunho pode ficar incompleto; o CNPJ, se vier preenchido, é conferido e guardado
 * normalizado (sem máscara, letras maiúsculas). Vazio limpa o campo.
 * Confere TUDO antes de recusar (QA de 19/12): horário, canais, CNPJ e tamanho dos textos saem numa resposta só, cada problema no seu
 * campo. Antes o erro do horário saía sem conferir os canais, e o dos canais sem conferir o resto: quem errava em dois lugares descobria
 * um de cada vez.
 */
export function prepararPatchRascunho(patch: Omit<Partial<DadosEmpresa>, 'canais'> & { canais?: EntradaCanais | null }): Partial<DadosEmpresa> {
  const saida: Partial<DadosEmpresa> = {};
  const problemas: ProblemaCampo[] = [];
  let noHorario = 0;
  let nosCanais = 0;
  if (patch.horario !== undefined) {
    // Horário (Frente H): `null` limpa; senão é conferido inteiro (o rascunho não guarda horário inválido, como o CNPJ).
    if (patch.horario === null) saida.horario = null;
    else {
      const doHorario = problemasDoHorario(patch.horario);
      noHorario = doHorario.length;
      problemas.push(...doHorario);
      if (!noHorario) saida.horario = normalizarHorario(patch.horario);
    }
  }
  if (patch.canais !== undefined) {
    // Canais de contato (Frente H, item 2): `null` (ou tudo vazio) limpa; senão cada campo é conferido, com erro no próprio campo.
    if (patch.canais === null) saida.canais = null;
    else {
      const { canais, problemas: dosCanais } = conferirCanais(patch.canais);
      nosCanais = dosCanais.length;
      problemas.push(...dosCanais);
      if (!nosCanais) saida.canais = canaisVazios(canais) ? null : canais;
    }
  }
  for (const campo of CAMPOS_DADOS_EMPRESA_V2) {
    const valor = patch[campo];
    if (valor === undefined) continue;
    if (campo === 'cnpj') {
      if (!valor.trim()) {
        saida.cnpj = '';
        continue;
      }
      // CNPJ longo demais já é CNPJ inválido: um problema só no campo.
      const normalizado = conferirCnpj(valor);
      if (!normalizado) problemas.push({ campo: 'cnpj', mensagem: CNPJ_INVALIDO });
      else saida.cnpj = normalizado;
      continue;
    }
    // O limite de cada texto é conferido aqui, e não na forma do pedido, para entrar na mesma resposta dos outros problemas.
    if (valor.length > LIMITES_DADOS_EMPRESA[campo]) problemas.push({ campo, mensagem: `Use no máximo ${LIMITES_DADOS_EMPRESA[campo]} caracteres.` });
    else saida[campo] = valor;
  }
  if (problemas.length) {
    // Problema só no horário ou só nos canais mantém o aviso próprio; em mais de um lugar, o aviso geral.
    const aviso = noHorario === problemas.length ? 'Confira o horário de funcionamento.' : nosCanais === problemas.length ? 'Confira os canais de contato.' : 'Confira os campos destacados.';
    throw new ErroValidacao(aviso, problemas);
  }
  return saida;
}

/** Publicar exige razão social e nome fantasia (de 2 a 120 caracteres) e CNPJ válido (obrigatório: João, 18/12). */
export function validarPublicacaoEmpresa(dados: DadosEmpresa): void {
  const problemas: ProblemaCampo[] = [];
  for (const campo of ['razaoSocial', 'nomeFantasia'] as const) {
    const valor = dados[campo].trim();
    if (!valor) problemas.push({ campo, mensagem: OBRIGATORIO });
    else if (valor.length < NOME_MINIMO || valor.length > NOME_MAXIMO) problemas.push({ campo, mensagem: `Use de ${NOME_MINIMO} a ${NOME_MAXIMO} caracteres.` });
  }
  if (!dados.cnpj.trim()) problemas.push({ campo: 'cnpj', mensagem: OBRIGATORIO });
  else if (conferirCnpj(dados.cnpj) !== dados.cnpj) problemas.push({ campo: 'cnpj', mensagem: CNPJ_INVALIDO });
  if (problemas.length) throw new ErroValidacao('Para publicar, confira os campos destacados.', problemas);
}

/**
 * Nome da conta no login e nas listas da Upp (decisão de 18/12): o nome fantasia publicado; antes da 1ª publicação, o nome interno
 * da conta (`tenants.nome`, definido pela Upp na criação). O rascunho não entra: só o que foi publicado muda o nome mostrado.
 */
export function nomeDeExibicao(publicada: DadosEmpresa | null, nomeInterno: string): string {
  return publicada?.nomeFantasia.trim() || nomeInterno;
}
