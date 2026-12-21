import { tamanhoEmCodePoints } from '../../../../compartilhado/domain/assinatura';
import { CAMPOS_HORARIO, type CampoHorario, ehCampoHorario, excedeMaximoFaixas, faixaHorarioValida, juntarFaixas, LIMITE_MENSAGEM_FORA, MAXIMO_FAIXAS, type FaixaHorario } from '../../../../compartilhado/domain/horario';
import type { ViolacaoPatch } from '../perfil';

// Horário da equipe do agente (DEV-364; docs/especificacoes/dev-364-horarios.md). São duas folhas do rascunho (`horarios.faixas` e
// `horarios.mensagemFora`) com regra FIXA, igual para todos os perfis: o horário é obrigatório para publicar em todo agente
// (`OBRIGATORIOS_FIXOS`), então não passam pela tabela de permissões do perfil. Quem pode editar o rascunho edita o horário; o cliente
// leitor só lê. Assim nenhum perfil existente precisa de migração para ganhar a etapa.



/** Teto do que a API aceita ANTES de juntar (7 dias vezes muitas faixas coladas); o limite que vale é `MAXIMO_FAIXAS`, depois de juntar. */
const MAXIMO_FAIXAS_ENVIADAS = 200;

/** Confere o formato e os limites do valor de uma folha de horário. Devolve `null` se serve. */
export function validarCampoHorario(campo: CampoHorario, valor: unknown): ViolacaoPatch | null {
  if (campo === 'horarios.mensagemFora') {
    if (typeof valor !== 'string') return { campo, motivo: 'TIPO_INVALIDO' };
    return tamanhoEmCodePoints(valor.trim()) > LIMITE_MENSAGEM_FORA ? { campo, motivo: 'LIMITE_EXCEDIDO', limite: LIMITE_MENSAGEM_FORA } : null;
  }
  if (!Array.isArray(valor) || valor.length > MAXIMO_FAIXAS_ENVIADAS || !valor.every(faixaHorarioValida)) return { campo, motivo: 'TIPO_INVALIDO' };
  return excedeMaximoFaixas(valor) ? { campo, motivo: 'LIMITE_EXCEDIDO', limite: MAXIMO_FAIXAS } : null;
}

/** Valor como é gravado: faixas juntadas e em ordem (dia e início); texto sem os espaços das pontas. Espera um valor já validado. */
export function gravarValorHorario(campo: CampoHorario, valor: unknown): unknown {
  return campo === 'horarios.mensagemFora' ? String(valor).trim() : juntarFaixas(valor as FaixaHorario[]).faixas;
}
