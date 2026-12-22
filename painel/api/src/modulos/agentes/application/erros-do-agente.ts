import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado, ErroProibido } from '../../../compartilhado/domain/erros';

// Recusas que o cliente resolve falando com a Upp. Para quem é da Upp, o texto diz o que fazer (DEV-361, seção 6): texto aprovado pelo João em 21/12.

export const erroAcessoDesligado = (ctx: ContextoAcesso) =>
  new ErroProibido(
    ctx.ehUpp ? 'O acesso desta empresa está desligado. Um administrador da Upp precisa liberar na aba Acesso.' : 'O acesso da sua empresa ao Personalizador ainda não foi liberado. Fale com a Upp.',
    'ACESSO_NAO_HABILITADO',
  );

export const erroForaDoCatalogo = (ctx: ContextoAcesso) =>
  new ErroNaoEncontrado(
    ctx.ehUpp ? 'Este modelo não está no catálogo desta empresa. Um administrador da Upp pode liberar em Perfis.' : 'Este agente não está disponível no catálogo da sua empresa.',
    'PERFIL_NAO_ENCONTRADO',
  );

export const erroPerfilIndisponivel = (ctx: ContextoAcesso) =>
  new ErroConflito(
    ctx.ehUpp ? 'O modelo deste agente não está mais liberado para esta empresa. Um administrador da Upp pode liberar em Perfis.' : 'O perfil deste agente não está mais disponível para a sua empresa. Fale com a Upp.',
    'PERFIL_INDISPONIVEL',
  );
