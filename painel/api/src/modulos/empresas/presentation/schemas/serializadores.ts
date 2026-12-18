import type { EmpresaDetalhada, EquipeEmpresa } from '../../domain/empresa';

/** Visão da Upp: tudo da empresa, com o resumo da integração (nunca token nem segredo). */
export function empresaParaUpp(e: EmpresaDetalhada) {
  return {
    id: e.id,
    slug: e.slug,
    nome: e.nome,
    master: e.master,
    ativo: e.ativo,
    acessoHabilitado: e.acessoHabilitado,
    limiteAgentes: e.limiteAgentes,
    setor: e.setor,
    produtos: e.produtos,
    diferenciais: e.diferenciais,
    publicoAlvo: e.publicoAlvo,
    // Transição até o EMP-6: a tela ainda lê o campo. O horário saiu do cadastro (DEV-364).
    horarioAtendimento: '',
    // Só o que a tela da Upp precisa: o token e o final dele são da conta cliente (`/tenant/integration`).
    integracao: { uppchannelConfigurada: e.integracao.uppchannelConfigurada },
    criadoEm: e.criadoEm,
    atualizadoEm: e.atualizadoEm,
  };
}

/** Visão do cliente: só o que ele pode ver da própria empresa. Sem liberação, integração nem contagens. */
export function empresaParaCliente(e: EmpresaDetalhada) {
  return {
    id: e.id,
    nome: e.nome,
    setor: e.setor,
    produtos: e.produtos,
    diferenciais: e.diferenciais,
    publicoAlvo: e.publicoAlvo,
    // Transição até o EMP-6: a tela ainda lê o campo. O horário saiu do cadastro (DEV-364).
    horarioAtendimento: '',
    limiteAgentes: e.limiteAgentes,
  };
}


