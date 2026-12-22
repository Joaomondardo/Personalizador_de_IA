import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

export const AMBIENTE = Symbol('AMBIENTE');

const booleano = z.enum(['true', 'false']).transform((v) => v === 'true');
const inteiro = (padrao: number, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  z.coerce.number().int().min(min).max(max).default(padrao);
const textoOpcional = z.preprocess((v) => (v === '' ? undefined : v), z.string().optional());

/**
 * Variáveis do painel-api. Segredos NÃO têm valor padrão: sem eles o processo não sobe
 * (docs/architecture.md, seções 2 e 7). Só o que não é segredo tem padrão.
 */
const esquema = z
  .object({
    /** Explícito e sem padrão: um ambiente sem NODE_ENV não sobe (evita herdar comportamento de desenvolvimento por omissão). */
    NODE_ENV: z.enum(['development', 'test', 'production'], { message: 'obrigatória: development, test ou production' }),
    DATABASE_URL: z.string().url().startsWith('postgres'),
    SESSAO_SEGREDO: z.string().min(32, 'mínimo de 32 caracteres'),
    CHAVE_CREDENCIAIS: z
      .string()
      .refine((v) => Buffer.from(v, 'base64').length === 32, 'precisa ser 32 bytes em base64'),
    MOTOR_URL: z.string().url(),
    MOTOR_TOKEN_SERVICO: z.string().min(32, 'mínimo de 32 caracteres'),
    GATEWAY_TOKEN_SERVICO: z.string().min(32, 'mínimo de 32 caracteres'),
    WEB_URL: z.string().url(),
    /** Segredo compartilhado com o Uppchannel: assina o link de entrada (HMAC). Sem valor padrão. */
    UPPCHANNEL_SEGREDO_ENTRADA: z.string().min(32, 'mínimo de 32 caracteres'),
    /** Segredo anterior, aceito durante a rotação do segredo de entrada. */
    UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(32, 'mínimo de 32 caracteres').optional()),
    /**
     * Segredo de ADMINISTRADOR da conta Upp (ADR sessao-administrativa-e-papel-master.md, SEC-4): assina o link de entrada da conta Upp.
     * Interno da Upp, nunca vai ao Uppchannel. Sem valor padrão; diferente de UPPCHANNEL_SEGREDO_ENTRADA. Nunca vai a log.
     */
    SEGREDO_ENTRADA_ADMIN: z.string().min(32, 'mínimo de 32 caracteres'),
    /** Segredo de administrador anterior, aceito durante a rotação. Na quebra de vidro o antigo NÃO vai para cá. */
    SEGREDO_ENTRADA_ADMIN_ANTERIOR: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(32, 'mínimo de 32 caracteres').optional()),
    /**
     * Entrada sem assinatura, SÓ para contas cliente (respostas, item 98): o app do Uppchannel não assina o link. Desligada por padrão.
     * Ligada, quem souber o id de uma empresa entra nela (risco aceito; cada entrada é auditada e há limite por IP). A conta Upp NUNCA entra
     * sem assinatura, com a variável ligada ou não.
     */
    ENTRADA_SEM_ASSINATURA: booleano.default('false'),
    /** Aceite explícito do risco: em produção, `ENTRADA_SEM_ASSINATURA=true` só sobe com `ENTRADA_SEM_ASSINATURA_ACEITO=sim`. */
    ENTRADA_SEM_ASSINATURA_ACEITO: textoOpcional,
    /** Fonte da lista de equipes: tabela local (padrão) ou API do Uppchannel (`GET /core/v2/department`; formato da resposta A CONFIRMAR). */
    EQUIPES_FONTE: z.enum(['local', 'uppchannel']).default('local'),
    API_PORTA: inteiro(3101, 1),
    /** Saltos de proxy confiáveis para X-Forwarded-For (padrão 1 = o rewrite do Next local). 0 = não confia em proxy. */
    PROXIES_CONFIAVEIS: inteiro(1, 0),
    WEB_PORTA: inteiro(3100, 1),
    MODO_DEMONSTRACAO: booleano.default('false'),
    LOG_DIR: z.string().default('var/logs'),
    LOG_RETENCAO_DIAS: inteiro(30, 1),
    UPPCHANNEL_API_URL: z.string().url().default('https://api.wts.chat'),
    // Item 10 da seção 15: não são segredo, então têm padrão.
    WORKER_ATIVO: booleano.default('true'),
    JOBS_INTERVALO_MS: inteiro(1000, 50),
    /**
     * Mensagens seguidas do mesmo contato (agrupamento): o atendimento espera isto depois da ÚLTIMA mensagem (cada mensagem nova
     * recomeça a contagem) e responde tudo junto, numa resposta só. 0 responde cada mensagem sem esperar.
     */
    ATENDIMENTO_ESPERA_AGRUPAR_MS: inteiro(12_000, 0, 60_000),
    /** Teto do agrupamento, contado da PRIMEIRA mensagem do grupo: passado dele, responde o que tem. 0 desliga o agrupamento. */
    ATENDIMENTO_TETO_AGRUPAR_MS: inteiro(45_000, 0, 300_000),
    UPPCHANNEL_RPS: inteiro(5, 1),
    UPLOAD_DIR: z.string().default('var/uploads'),
    UPLOAD_MAX_MB: inteiro(20, 1),
    /** Modelo de visão que lê imagens e PDF escaneado da base de conhecimento (precisa aceitar imagem e PDF em chat completions). */
    MODELO_VISAO_DOCUMENTOS: z.string().min(1).default('gpt-4o-mini'),
    VISAO_TIMEOUT_MS: inteiro(90_000, 5_000, 180_000),
    LINK_FETCH_MAX_BYTES: inteiro(2_000_000, 1024),
    LINK_FETCH_TIMEOUT_MS: inteiro(10_000, 500),
    /**
     * Checagem de conflito entre as regras ao publicar (DEV-364). Ausente: ligada só em demonstração (a decisão do João, 21/12: fora dela nasce
     * desligada, e a Upp liga no servidor). Um valor explícito vale nos dois sentidos. O padrão é aplicado depois do `superRefine`.
     */
    CHECAGEM_CONFLITO_ATIVA: booleano.optional(),
    /** Tem de ser um modelo de raciocínio: a chamada manda o esforço (`verificador-conflitos.openai.ts`). */
    CHECAGEM_CONFLITO_MODELO: z.string().min(1).default('gpt-6-luna'),
    /** Prazo da chamada à IA. O teto é 15 s: a transação de publicar tem limite de 15 s e a chamada fica fora dela, mas o proxy não espera mais que isso. */
    CHECAGEM_CONFLITO_TIMEOUT_MS: inteiro(15_000, 1_000, 15_000),
    /**
     * Coleta dos números do atendimento no Uppchannel, a cada 15 minutos (PR D4). Ausente: ligada só em demonstração, onde os números são fictícios
     * e nada sai para a rede. Um valor explícito vale nos dois sentidos.
     */
    COLETA_NUMEROS_ATIVA: booleano.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR !== undefined && v.UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR === v.UPPCHANNEL_SEGREDO_ENTRADA) {
      ctx.addIssue({ code: 'custom', path: ['UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR'], message: 'não pode ser igual ao segredo atual (a rotação não teria efeito)' });
    }
    // SEC-4: o segredo de administrador e o do Uppchannel nunca se confundem (nem na rotação).
    const doUppchannel = [v.UPPCHANNEL_SEGREDO_ENTRADA, v.UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR].filter((x): x is string => x !== undefined);
    if (doUppchannel.includes(v.SEGREDO_ENTRADA_ADMIN)) {
      ctx.addIssue({ code: 'custom', path: ['SEGREDO_ENTRADA_ADMIN'], message: 'precisa ser diferente de UPPCHANNEL_SEGREDO_ENTRADA' });
    }
    if (v.SEGREDO_ENTRADA_ADMIN_ANTERIOR !== undefined) {
      if (v.SEGREDO_ENTRADA_ADMIN_ANTERIOR === v.SEGREDO_ENTRADA_ADMIN) {
        ctx.addIssue({ code: 'custom', path: ['SEGREDO_ENTRADA_ADMIN_ANTERIOR'], message: 'não pode ser igual ao segredo atual (a rotação não teria efeito)' });
      }
      if (doUppchannel.includes(v.SEGREDO_ENTRADA_ADMIN_ANTERIOR)) {
        ctx.addIssue({ code: 'custom', path: ['SEGREDO_ENTRADA_ADMIN_ANTERIOR'], message: 'precisa ser diferente de UPPCHANNEL_SEGREDO_ENTRADA' });
      }
    }
    if (v.MODO_DEMONSTRACAO) {
      // A demonstração só existe em máquina local: painel e banco em loopback.
      if (!ehLoopback(v.WEB_URL)) ctx.addIssue({ code: 'custom', path: ['MODO_DEMONSTRACAO'], message: 'o modo demonstração exige WEB_URL em localhost, 127.0.0.1 ou [::1]' });
      if (!ehLoopback(v.DATABASE_URL)) ctx.addIssue({ code: 'custom', path: ['MODO_DEMONSTRACAO'], message: 'o modo demonstração exige DATABASE_URL em localhost, 127.0.0.1 ou [::1]' });
    }
    if (v.NODE_ENV === 'production' && v.MODO_DEMONSTRACAO) {
      ctx.addIssue({
        code: 'custom',
        path: ['MODO_DEMONSTRACAO'],
        message: 'o modo demonstração não pode ficar ligado em produção',
      });
    }
    if (v.NODE_ENV === 'production' && v.ENTRADA_SEM_ASSINATURA && v.ENTRADA_SEM_ASSINATURA_ACEITO !== 'sim') {
      ctx.addIssue({
        code: 'custom',
        path: ['ENTRADA_SEM_ASSINATURA'],
        message: 'em produção, a entrada sem assinatura só liga com ENTRADA_SEM_ASSINATURA_ACEITO=sim (quem souber o id de uma empresa entra nela)',
      });
    }
    if (v.NODE_ENV === 'production' && !v.UPPCHANNEL_API_URL.startsWith('https://')) {
      ctx.addIssue({ code: 'custom', path: ['UPPCHANNEL_API_URL'], message: 'precisa usar https em produção (o token do Uppchannel viaja nesse endereço)' });
    }
  })
  .transform((v) => ({ ...v, CHECAGEM_CONFLITO_ATIVA: v.CHECAGEM_CONFLITO_ATIVA ?? v.MODO_DEMONSTRACAO, COLETA_NUMEROS_ATIVA: v.COLETA_NUMEROS_ATIVA ?? v.MODO_DEMONSTRACAO }));

export type Ambiente = z.infer<typeof esquema>;

/** `true` se o endereço aponta para esta máquina (localhost, 127.0.0.1 ou ::1). Texto inválido não é loopback. */
export function ehLoopback(endereco: string): boolean {
  try {
    const host = new URL(endereco).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  } catch {
    return false;
  }
}

/**
 * Pessoas fictícias (prefixos reservados) só valem em `development` e `test` com `WEB_URL` e `DATABASE_URL` em loopback
 * (SEC-7, ajustado pelo cto). Mesma regra do `MODO_DEMONSTRACAO`. A API não recebe `DATABASE_URL_DONO`.
 */
export function aceitaPessoasFicticias(a: Pick<Ambiente, 'NODE_ENV' | 'WEB_URL' | 'DATABASE_URL'>): boolean {
  return (a.NODE_ENV === 'development' || a.NODE_ENV === 'test') && ehLoopback(a.WEB_URL) && ehLoopback(a.DATABASE_URL);
}

/** O painel é servido por https: decide `Secure` do cookie (não o NODE_ENV). */
export function painelEmHttps(ambiente: Pick<Ambiente, 'WEB_URL'>): boolean {
  return new URL(ambiente.WEB_URL).protocol === 'https:';
}

/** Raiz do repositório: o diretório acima de `painel/` (procura a partir deste arquivo, não do cwd). */
export function raizRepositorio(): string {
  let atual = __dirname;
  for (let i = 0; i < 10; i++) {
    if (existsSync(join(atual, 'docker-compose.yml')) && existsSync(join(atual, 'painel'))) return atual;
    const pai = dirname(atual);
    if (pai === atual) break;
    atual = pai;
  }
  throw new Error('Raiz do repositório não encontrada (esperado docker-compose.yml ao lado de painel/).');
}

/** Resolve um caminho de configuração (ex.: LOG_DIR) a partir da raiz do repositório. */
export function caminhoDaRaiz(caminho: string): string {
  return isAbsolute(caminho) ? caminho : resolve(raizRepositorio(), caminho);
}

/** Carrega o .env da raiz sem sobrescrever variáveis já definidas no processo. */
export function carregarArquivoEnv(): void {
  const arquivo = join(raizRepositorio(), '.env');
  if (existsSync(arquivo)) dotenv.config({ path: arquivo, quiet: true });
}

let memoizado: Ambiente | undefined;

/**
 * O docker-compose repassa `${VAR:-}`: variável que não está no `.env` chega como texto vazio. Para estas, vazio vale como ausente
 * (o esquema aplica o padrão).
 */
const VAZIO_VALE_AUSENTE = ['UPPCHANNEL_API_URL', 'UPPCHANNEL_RPS', 'ENTRADA_SEM_ASSINATURA', 'CHECAGEM_CONFLITO_ATIVA', 'COLETA_NUMEROS_ATIVA'] as const;

function semVazios(fonte: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const resultado: NodeJS.ProcessEnv = { ...fonte };
  for (const nome of VAZIO_VALE_AUSENTE) if (resultado[nome]?.trim() === '') delete resultado[nome];
  return resultado;
}

/** Fail-fast: lista as variáveis com problema (nunca os valores) e derruba o processo. */
export function carregarAmbiente(fonte?: NodeJS.ProcessEnv): Ambiente {
  if (!fonte && memoizado) return memoizado;
  if (!fonte) carregarArquivoEnv();
  const resultado = esquema.safeParse(semVazios(fonte ?? process.env));
  if (!resultado.success) {
    const linhas = resultado.error.issues.map((i) => `  - ${i.path.join('.') || '(geral)'}: ${i.message}`);
    throw new Error(`Ambiente inválido. Corrija o .env (veja .env.example):\n${linhas.join('\n')}`);
  }
  if (!fonte) memoizado = resultado.data;
  return resultado.data;
}
