import type { ItemConhecimento, ResumoBase } from '../../domain/tipos';
import type { DetalheBase, RevisaoComAutor } from '../../application/use-cases/dto';

export function serializarBase(b: ResumoBase) {
  return {
    id: b.id,
    nome: b.nome,
    descricao: b.descricao,
    tipo: b.tipo,
    quantidadeItens: b.quantidadeItens,
    itensProntos: b.itensProntos,
    itensProcessando: b.itensProcessando,
    itensComErro: b.itensComErro,
    tamanhoBytes: b.tamanhoBytes,
    disponibilidade: b.disponibilidade,
    numeroRevisao: b.numeroRevisao,
    revisaoAtualId: b.revisaoAtualId,
    arquivada: b.arquivadaEm !== null,
    arquivadaEm: b.arquivadaEm,
    criadoEm: b.criadoEm,
    atualizadoEm: b.atualizadoEm,
  };
}

export function serializarItem(i: ItemConhecimento) {
  return {
    id: i.id,
    itemLogicoId: i.itemLogicoId,
    tipo: i.tipo,
    titulo: i.titulo,
    origem: i.origem,
    pergunta: i.pergunta,
    resposta: i.resposta,
    status: i.status,
    erro: i.erro,
    tamanhoBytes: i.tamanhoBytes,
    cardId: i.cardId,
    criadoEm: i.criadoEm,
    atualizadoEm: i.atualizadoEm,
  };
}

export function serializarDetalhe(d: DetalheBase) {
  return { ...serializarBase(d), itens: d.itens.map(serializarItem) };
}

export function serializarRevisao(r: RevisaoComAutor) {
  return {
    id: r.id,
    numero: r.numero,
    resumo: r.resumo,
    // Só o nome: o cliente lê esta resposta, e o id da pessoa não sai (DEV-361).
    autor: { nome: r.autorNome },
    modeloEmbedding: r.modeloEmbedding,
    quantidadeItens: r.quantidadeItens,
    atual: r.atual,
    criadoEm: r.criadoEm,
  };
}
