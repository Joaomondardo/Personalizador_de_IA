import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ContextoAcesso } from '../domain/contexto-acesso';
import { ErroAplicacao, ErroIndisponivel, ErroNaoAutenticado, ErroProibido } from '../domain/erros';
import { JanelaDeAvisos } from '../domain/janela-avisos';
import { ehPapelCliente, type Papel, temAcesso } from '../domain/papeis';
import { EventBus } from '../infrastructure/event-bus';
import { CHAVE_PAPEIS, CHAVE_PUBLICO, CHAVE_SESSAO_BASICA, CHAVE_SOMENTE_CLIENTE } from './decorators';
import { ehRotaInterna } from './guarda-servico';
import { COOKIE_SESSAO, RegistroValidadorSessao, type ResolucaoSessao, SessaoService, type DadosSessao } from './sessao.service';
import './tipos-express';

/** Amostragem do `acesso.negado` da sessão restrita: uma linha por ator e rota a cada 10 min (o 403 sai sempre). */
const JANELA_NEGADO_RESTRITA_MS = 10 * 60_000;

/**
 * Autentica pelo cookie `upp_sessao`, monta o ContextoAcesso e confere `@Papeis(...)`.
 * Em rota `@Publico()` o contexto é montado se houver sessão válida, mas não é exigido.
 *
 * Ordem de decisão (P9, §5.3): contexto -> público -> sem contexto 401 -> lista positiva de papéis (403, salvo
 * `@SessaoBasica`) -> `@SomenteCliente` (tipo da conta CLIENTE e papel de cliente) -> `@Papeis`.
 */
@Injectable()
export class GuardaSessao implements CanActivate {
  private readonly avisosRestrita = new JanelaDeAvisos(JANELA_NEGADO_RESTRITA_MS);

  constructor(
    private readonly reflector: Reflector,
    private readonly sessao: SessaoService,
    private readonly validador: RegistroValidadorSessao,
    private readonly eventos: EventBus,
  ) {}

  async canActivate(ec: ExecutionContext): Promise<boolean> {
    const req = ec.switchToHttp().getRequest<Request>();
    if (ehRotaInterna(req)) return true; // protegida pelo GuardaServico

    const alvos = [ec.getHandler(), ec.getClass()];
    const publico = this.reflector.getAllAndOverride<boolean>(CHAVE_PUBLICO, alvos) === true;

    let tipoConta: DadosSessao['tipo'] | null = null;
    const token = (req.cookies as Record<string, string> | undefined)?.[COOKIE_SESSAO];
    if (token) {
      const dados = await this.sessao.ler(token);
      if (dados) {
        let r: ResolucaoSessao | null = null;
        try {
          r = await this.validador.resolver(dados);
        } catch (erro) {
          // Falha ao decidir o papel (ex.: livro de papéis ilegível, 503) fecha o acesso. Em rota pública o guard segue sem contexto.
          if (!publico) throw erro instanceof ErroAplicacao ? erro : new ErroIndisponivel('Não foi possível confirmar o seu acesso agora. Tente novamente em instantes.', 'SESSAO_INDISPONIVEL');
        }
        if (r) {
          // A sessão é da conta: `ctx.tenantId` é sempre a conta do cookie (nunca trocada por parâmetro).
          req.ctx = ContextoAcesso.deUsuario({
            usuarioId: r.usuarioId,
            usuarioNome: r.usuarioNome,
            tenantId: dados.tenantId,
            papel: r.papel,
            requestId: req.requestId ?? 'sem-id',
          });
          tipoConta = dados.tipo;
          req.sessaoExpiraEmMs = dados.expiraEmMs;
          req.sessaoEmitidaEmMs = dados.emitidaEmMs;
          req.sessaoAssinada = dados.assinada;
          req.pessoaSessao = dados.pessoa;
        }
      }
    }

    if (publico) return true;
    if (!req.ctx) throw new ErroNaoAutenticado();

    // Lista positiva: papel sem acesso (UPP_SEM_ACESSO, SISTEMA ou desconhecido) só passa em rota `@SessaoBasica()`.
    const sessaoBasica = this.reflector.getAllAndOverride<boolean>(CHAVE_SESSAO_BASICA, alvos) === true;
    if (!sessaoBasica && !temAcesso(req.ctx.papel)) {
      this.negar(req, req.ctx.papel === 'UPP_SEM_ACESSO' ? 'upp_sem_acesso' : 'papel_sem_acesso');
      throw new ErroProibido();
    }

    // Rota de dado de cliente: a conta Upp não entra (qualquer papel). Segunda defesa: o papel também precisa ser de cliente.
    const somenteCliente = this.reflector.getAllAndOverride<boolean>(CHAVE_SOMENTE_CLIENTE, alvos) === true;
    if (somenteCliente) {
      if (tipoConta !== 'CLIENTE') {
        this.negar(req, 'upp_em_rota_de_cliente');
        throw new ErroProibido();
      }
      if (!ehPapelCliente(req.ctx.papel)) {
        this.negar(req, 'papel_fora_de_rota_de_cliente');
        throw new ErroProibido();
      }
    }

    const papeis = this.reflector.getAllAndOverride<Papel[] | undefined>(CHAVE_PAPEIS, alvos);
    if (papeis?.length && !papeis.includes(req.ctx.papel as Papel)) {
      this.negar(req);
      throw new ErroProibido();
    }
    return true;
  }

  /** Acesso negado é auditado: o módulo auditoria escuta este evento. A sessão restrita é amostrada por ator e rota. */
  private negar(req: Request, motivo?: string): void {
    const ctx = req.ctx;
    if (!ctx) return;
    const rota = `${req.method} ${req.route?.path ?? '(sem rota)'}`;
    if (ctx.papel === 'UPP_SEM_ACESSO' && !this.avisosRestrita.permitir(`${ctx.usuarioId ?? ''}|${rota}`)) return;
    this.eventos.emitir({
      nome: 'acesso.negado',
      tenantId: ctx.tenantId,
      usuarioId: ctx.usuarioId,
      dados: {
        rota,
        papel: ctx.papel,
        nomeUsuario: ctx.usuarioNome,
        requestId: ctx.requestId,
        ...(motivo ? { motivo } : {}),
      },
    });
  }
}
