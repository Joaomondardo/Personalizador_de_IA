import { canaisIguais, resumoDosCanais } from '../../../../compartilhado/domain/canais-empresa';
import { horariosIguais, resumoDoHorario } from '../../../../compartilhado/domain/horario-empresa';
import { CAMPOS_DADOS_EMPRESA_V2, type DadosEmpresa } from '../dados-empresa';

/** Um campo que mudou entre duas versões: id do C2 (`empresa.*`), antes (`de`) e depois (`para`). Mesmo formato do agente (HIS-1). */
export interface MudancaDadoEmpresa {
  campo: `empresa.${string}`;
  de: string;
  para: string;
}

/** A tela da empresa ("Sobre a empresa") é uma etapa só. */
export interface MudancasDaEtapaEmpresa {
  etapa: 'empresa';
  mudancas: MudancaDadoEmpresa[];
}

/**
 * HIS-3 (DEV-366): a empresa segue o formato do histórico do agente (decisão 8; C10, João, 18/12, itens 45 e 57): lista por etapa, só os
 * campos que mudaram, com antes e depois, na ordem dos campos. Sem mudança, a lista é vazia. O CNPJ entra como os outros (nunca em log).
 */
export function compararDadosEmpresa(a: DadosEmpresa, b: DadosEmpresa): MudancasDaEtapaEmpresa[] {
  const mudancas: MudancaDadoEmpresa[] = CAMPOS_DADOS_EMPRESA_V2.filter((c) => a[c] !== b[c]).map((c) => ({ campo: `empresa.${c}`, de: a[c], para: b[c] }));
  // Horário (Frente H): uma linha de resumo por lado; sem horário = texto vazio.
  if (!horariosIguais(a.horario, b.horario)) mudancas.push({ campo: 'empresa.horario', de: resumoDoHorario(a.horario), para: resumoDoHorario(b.horario) });
  if (!canaisIguais(a.canais, b.canais)) mudancas.push({ campo: 'empresa.canais', de: resumoDosCanais(a.canais), para: resumoDosCanais(b.canais) });
  return mudancas.length > 0 ? [{ etapa: 'empresa', mudancas }] : [];
}
