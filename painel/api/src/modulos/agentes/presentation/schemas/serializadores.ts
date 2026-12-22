import type { RevisaoRascunhoRegistro } from '../../domain/registros';
import type { DetalheVersao, ItemDaLista, ItemVersao } from '../../application/use-cases/consultar-versoes.use-case';

/** Lista explícita de campos: nada sai da resposta por acidente. */
const camposDaVersao = (v: ItemVersao) => ({
  id: v.id,
  numero: v.numero,
  autorNome: v.autorNome,
  criadoEm: v.criadoEm,
  nota: v.nota,
  origem: v.origem,
  vigente: v.vigente,
  publicadaComConflito: v.publicadaComConflito,
});

export const serializarVersao = (v: ItemDaLista) => ({ ...camposDaVersao(v), mudou: v.mudou });

export const serializarDetalheVersao = (v: DetalheVersao) => ({
  ...camposDaVersao(v),
  config: v.config,
  resumo: v.resumo,
  // Só a Upp recebe o prompt e o manifesto: o use case já deixa `null` para o cliente.
  ...(v.promptCompilado !== null ? { promptCompilado: v.promptCompilado, execucao: v.execucao } : {}),
});

export const serializarRevisaoRascunho = (r: RevisaoRascunhoRegistro) => ({
  id: r.id,
  numero: r.numero,
  motivo: r.motivo,
  restauradaVersaoId: r.restauradaVersaoId,
  autorNome: r.autorNome,
  criadoEm: r.criadoEm,
});
