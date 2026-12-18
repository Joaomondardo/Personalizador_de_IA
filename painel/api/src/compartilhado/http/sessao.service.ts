import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Response } from 'express';
import type { Papel } from '../domain/papeis';
import { AMBIENTE, type Ambiente, painelEmHttps } from '../infrastructure/ambiente';

export const COOKIE_SESSAO = 'upp_sessao';
const DURACAO_SEGUNDOS = 8 * 60 * 60;

/** Tipo da conta: `UPP` se o tenant é o master (derivado no servidor, nunca do link), `CLIENTE` nos demais. */
export type TipoConta = 'UPP' | 'CLIENTE';

export interface PessoaSessao {
  id?: string;
  nome?: string;
}

/**
 * O que o cookie afirma. Nenhum papel sai do cookie (o claim `papel` é recusado): o papel é decidido pelo
 * validador registrado pelo módulo `acesso`, a cada requisição (P9).
 */
export interface DadosSessao {
  /** Conta (tenant) da sessão. */
  tenantId: string;
  tipo: TipoConta;
  /** Ator gravado no cookie (claim `sub`, uuid): derivado da pessoa do link assinado ou o próprio tenant. */
  ator: string;
  /** Rótulo exibível do ator (texto não confiável: nunca decide permissão). */
  nome: string;
  pessoa: PessoaSessao | null;
  /** `true` só quando a entrada passou pela verificação da assinatura (claim `ass`, booleano estrito). */
  assinada: boolean;
  /** Instante de emissão do cookie em ms (claim `ims`). Base da revogação por conta e por pessoa. */
  emitidaEmMs: number;
  /** Expiração do cookie em ms (claim `exp`): o SSE fecha nesse horário. */
  expiraEmMs?: number;
}

/** Resultado do validador: o papel e o autor valem para esta requisição. `null` do validador = sessão inválida (401). */
export interface ResolucaoSessao {
  papel: Papel;
  usuarioId: string;
  usuarioNome: string;
}

interface PayloadSessao {
  tid: string;
  tipo: TipoConta;
  sub: string;
  nome: string;
  pessoa?: PessoaSessao;
  /** Entrada com assinatura verificada. Não é papel: o papel nunca viaja no cookie. */
  ass: boolean;
  /** Emissão em ms: o `iat` padrão tem só segundos, pouco para comparar com o marcador de revogação. */
  ims: number;
  iat?: number;
  exp?: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cookie de sessão (JWT HS256, httpOnly, SameSite=Lax, Secure em produção). */
@Injectable()
export class SessaoService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  async iniciar(
    res: Response,
    dados: { tenantId: string; tipo: TipoConta; ator: string; nome: string; pessoa: PessoaSessao | null; assinada: boolean },
  ): Promise<void> {
    const payload: PayloadSessao = {
      tid: dados.tenantId,
      tipo: dados.tipo,
      sub: dados.ator,
      nome: dados.nome,
      ...(dados.pessoa ? { pessoa: dados.pessoa } : {}),
      ass: dados.assinada,
      ims: Date.now(),
    };
    const token = await this.jwt.signAsync(payload, { expiresIn: DURACAO_SEGUNDOS, algorithm: 'HS256' });
    res.cookie(COOKIE_SESSAO, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: painelEmHttps(this.ambiente),
      path: '/',
      maxAge: DURACAO_SEGUNDOS * 1000,
    });
  }

  encerrar(res: Response): void {
    res.clearCookie(COOKIE_SESSAO, {
      httpOnly: true,
      sameSite: 'lax',
      secure: painelEmHttps(this.ambiente),
      path: '/',
    });
  }

  /**
   * Cookie de formato antigo (com `tat`, `papel` ou sem `tipo`/`ims`) é recusado: a sessão por usuário acabou.
   * `assinada` é booleano estrito: `"true"` em texto, ausente ou outro valor contam como não assinado.
   */
  async ler(token: string): Promise<DadosSessao | null> {
    try {
      const p = await this.jwt.verifyAsync<PayloadSessao & Record<string, unknown>>(token, { algorithms: ['HS256'] });
      if ('tat' in p || 'papel' in p) return null;
      if (p.tipo !== 'UPP' && p.tipo !== 'CLIENTE') return null;
      if (typeof p.tid !== 'string' || !UUID.test(p.tid) || typeof p.sub !== 'string' || !UUID.test(p.sub)) return null;
      if (typeof p.ims !== 'number') return null;
      const expiraEmMs = typeof p.exp === 'number' ? p.exp * 1000 : undefined;
      return {
        tenantId: p.tid.toLowerCase(),
        tipo: p.tipo,
        ator: p.sub.toLowerCase(),
        nome: typeof p.nome === 'string' ? p.nome : '',
        pessoa: p.pessoa && typeof p.pessoa === 'object' ? { id: stringOuUndefined(p.pessoa.id), nome: stringOuUndefined(p.pessoa.nome) } : null,
        assinada: p.ass === true,
        emitidaEmMs: p.ims,
        expiraEmMs,
      };
    } catch {
      return null;
    }
  }
}

function stringOuUndefined(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

/**
 * Ponto de extensão: o módulo `acesso` registra aqui quem resolve o papel e confere que a conta continua ativa e
 * com acesso, sem o kernel depender de módulo de negócio. Sem validador registrado, a sessão é inválida (401).
 */
@Injectable()
export class RegistroValidadorSessao {
  private resolvedor?: (dados: DadosSessao) => Promise<ResolucaoSessao | null>;

  /** Só uma vez: uma segunda chamada é erro de montagem do módulo. */
  registrar(resolvedor: (dados: DadosSessao) => Promise<ResolucaoSessao | null>): void {
    if (this.resolvedor) throw new Error('Validador de sessão já registrado.');
    this.resolvedor = resolvedor;
  }

  /** `null` = sessão inválida. Pode lançar `ErroIndisponivel` (503) quando o livro de papéis não pôde ser lido. */
  async resolver(dados: DadosSessao): Promise<ResolucaoSessao | null> {
    return this.resolvedor ? this.resolvedor(dados) : null;
  }
}
