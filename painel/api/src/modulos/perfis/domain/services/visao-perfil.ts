import { constantesFormatacao } from '../../../../compartilhado/domain/formatacao-mensagem';
import { CATALOGO_CONDUTA } from '../../../../compartilhado/domain/regras-conduta';
import { catalogoTons } from '../../../../compartilhado/domain/sugestoes-tom';
import type { PapelContexto } from '../../../../compartilhado/domain/papeis';
import {
  CAMPOS_COM_LIMITE,
  CAMPOS_LISTA,
  CAMPOS_PERMISSAO,
  CAMPOS_SO_DA_UPP,
  CHAVE_LIMITE_RESPOSTA,
  DEFINICAO_CAMPOS,
  REGRAS_PROTEGIDAS_PADRAO,
} from '../campos';
import type {
  HabilidadeCatalogo,
  HabilidadeDoPerfil,
  PerfilAgente,
  PerfilCompleto,
  PerfilParaCliente,
} from '../perfil';
import { IDS_OBRIGAVEIS, OBRIGATORIOS_FIXOS } from '../catalogo';
import { projetarParaPapel } from './politica-campos';

/**
 * Resposta do perfil para o cliente. Só habilidades funcionais (as do catálogo recebido) e
 * visíveis aparecem, já com nome e descrição, porque o cliente não lê o catálogo bruto.
 * Não leva `funcao`, `idioma`, `padroes` nem regras internas.
 */
export function montarPerfilParaCliente(
  perfil: PerfilAgente,
  papel: PapelContexto,
  catalogoFuncional: HabilidadeCatalogo[],
): PerfilParaCliente {
  const p = projetarParaPapel(perfil, papel);
  const habilidades: HabilidadeDoPerfil[] = [];
  for (const h of catalogoFuncional) {
    const nivel = p.habilidades[h.chave];
    if (nivel) habilidades.push({ chave: h.chave, nome: h.nome, descricao: h.descricao, tipo: h.tipo, nivel });
  }
  return {
    id: p.id,
    nome: p.nome,
    descricao: p.descricao,
    regras: p.regrasVisiveis.map((r) => ({ id: r.id, texto: r.texto })),
    permissoes: p.permissoes,
    habilidades,
    limites: p.limites,
    // Já projetados: sem as orientações do sim e do não (são da Upp) e vazios quando a escolha do objetivo está oculta.
    objetivos: p.objetivos,
    obrigatorios: [...perfil.obrigatorios],
    cardsBase: perfil.cardsBase.map((c) => ({ ...c, orientacoes: [...c.orientacoes] })),
    selos: [...p.selos],
  };
}

/** Só o contrato de `PerfilAgente`: tira disponibilidade e datas antes de entregar a outro módulo. */
export function paraPerfilAgente(p: PerfilCompleto): PerfilAgente {
  return {
    id: p.id,
    nome: p.nome,
    descricao: p.descricao,
    funcao: p.funcao,
    metodo: p.metodo,
    idioma: p.idioma,
    regrasProtegidas: p.regrasProtegidas,
    padroes: p.padroes,
    permissoes: p.permissoes,
    habilidades: p.habilidades,
    limites: p.limites,
    ativo: p.ativo,
    todasEmpresas: p.todasEmpresas,
    situacaoCatalogo: p.situacaoCatalogo,
    objetivos: p.objetivos,
    obrigatorios: p.obrigatorios,
    cardsBase: p.cardsBase,
    selos: p.selos,
    quandoUsar: p.quandoUsar,
  };
}

/** Para a tela de criação da Upp: folhas, tipos, chaves de limite e as regras que não podem faltar. */
export function modeloDePerfil() {
  return {
    campos: CAMPOS_PERMISSAO.map((campo) => ({ campo, tipo: DEFINICAO_CAMPOS[campo].tipo })),
    camposComLimite: [...CAMPOS_COM_LIMITE],
    camposLista: [...CAMPOS_LISTA],
    camposSoDaUpp: [...CAMPOS_SO_DA_UPP],
    chaveLimiteResposta: CHAVE_LIMITE_RESPOSTA,
    catalogoConduta: CATALOGO_CONDUTA.map((r) => ({ ...r })),
    catalogoTons: catalogoTons(),
    constantes: constantesFormatacao(),
    regrasProtegidasPadrao: REGRAS_PROTEGIDAS_PADRAO.map((r) => ({ ...r })),
    idsObrigaveis: [...IDS_OBRIGAVEIS],
    obrigatoriosFixos: [...OBRIGATORIOS_FIXOS],
  };
}
