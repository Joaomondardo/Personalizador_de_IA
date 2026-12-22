'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alerta, Botao, CascaAutenticacao, Esqueleto } from '@/componentes';
import { ErroApi, api } from '@/lib/api';
import { rotaInicial, type ContaSessao, type CorpoEntrada, type RespostaEntrada, type Sessao } from '../_tipos/acesso';
import { normalizarCompany } from './company';

type Estado = 'entrando' | 'indisponivel' | 'erro-rede' | 'aguardar' | 'trocar-conta';

/**
 * Por que a troca precisa de confirmacao (ADR da P9, SEC-8). Ja ha uma sessao aberta e o link novo:
 * - conta: e de OUTRA conta;
 * - pessoa: e da mesma conta Upp, assinado, mas para OUTRA pessoa que a sessao atual (so a sessao assinada traz `pessoa.id`). So na conta Upp:
 *   o comportamento das empresas clientes nao muda (padrao 49 do design system: mesma conta entra direto).
 */
type MotivoTroca = 'conta' | 'pessoa';

/** Decide se a entrada nova troca uma sessao em vigor sem que a pessoa tenha pedido. null = pode entrar direto. */
function motivoDaTroca(atual: Sessao, entrada: CorpoEntrada): MotivoTroca | null {
  if (atual.conta.id.toLowerCase() !== entrada.company) return 'conta';
  if (atual.conta.tipo !== 'UPP') return null;
  if (atual.assinada && atual.pessoa?.id && entrada.sig && entrada.pessoaId && atual.pessoa.id !== entrada.pessoaId) return 'pessoa';
  return null;
}

const TEXTO_TROCA: Record<MotivoTroca, { titulo: string; aviso: string }> = {
  conta: { titulo: 'Trocar de conta?', aviso: 'Se você trocar, a sessão atual é encerrada neste navegador. Confirme só se você pediu para abrir outra conta.' },
  pessoa: { titulo: 'Trocar de pessoa?', aviso: 'Este acesso é de outra pessoa. Se você trocar, a sessão atual é encerrada neste navegador. Confirme só se você pediu para entrar como outra pessoa.' },
};

/** Estado da tela para uma falha: rede fora ou erro do servidor pode tentar de novo; 429 (limite de entradas) pede para aguardar; o resto e a recusa generica. */
function estadoDaFalha(e: unknown): Estado {
  if (!(e instanceof ErroApi)) return 'indisponivel';
  if (e.status === 0 || e.status >= 500) return 'erro-rede';
  return e.status === 429 ? 'aguardar' : 'indisponivel';
}

/** Tela unica para qualquer recusa do link: nunca diz o motivo (assinatura, validade, uso repetido, conta desligada). */
export function AcessoIndisponivel({ saiu }: { saiu?: boolean }) {
  if (saiu) {
    return (
      <CascaAutenticacao titulo="Você saiu do painel" apoio="Para voltar, abra o painel de novo pelo Uppchannel.">
        <Alerta tom="success">Sua sessão foi encerrada neste navegador.</Alerta>
      </CascaAutenticacao>
    );
  }
  return (
    <CascaAutenticacao titulo="Acesso indisponível" apoio="Não foi possível abrir o painel por este endereço. Abra o painel pelo Uppchannel ou peça um novo acesso à Upp.">
      <Alerta tom="info">Cada acesso vale por pouco tempo e só pode ser usado uma vez. Se o seu já foi usado ou venceu, abra o painel de novo pelo Uppchannel.</Alerta>
    </CascaAutenticacao>
  );
}

/**
 * Le os parametros do link como chegaram (o HMAC cobre os valores originais: nada de trim, caixa ou conversao).
 * Devolve null quando o endereco nao traz parametros de entrada, 'invalida' quando traz mas nao tem o formato esperado.
 * Sem assinatura (so a conta e, se vierem, a pessoa): o corpo segue sem `sig`, e quem decide e a API. Ela so aceita com ENTRADA_SEM_ASSINATURA
 * ligada e so para conta cliente; a conta Upp e sempre recusada. A web nao sabe o tipo da conta nem a configuracao, por isso nao decide aqui.
 * Link assinado pela metade (falta `sig`, `exp` ou `nonce`) e 'invalida', e o POST nem sai.
 */
function lerEntrada(params: URLSearchParams): CorpoEntrada | 'invalida' | null {
  const company = params.get('company');
  const exp = params.get('exp');
  const nonce = params.get('nonce');
  const sig = params.get('sig');
  const pessoaId = params.get('pessoaId');
  const pessoaNome = params.get('pessoaNome');
  if (company === null && exp === null && nonce === null && sig === null) return null;
  const uuid = normalizarCompany(company);
  if (!uuid) return 'invalida';
  const corpo: CorpoEntrada = { company: uuid };
  if (pessoaId) corpo.pessoaId = pessoaId;
  if (pessoaNome) corpo.pessoaNome = pessoaNome;
  if (sig === null && exp === null && nonce === null) return corpo;
  if (!sig || !nonce || exp === null) return 'invalida';
  if (!/^\d{1,12}$/.test(exp)) return 'invalida';
  corpo.exp = Number(exp);
  corpo.nonce = nonce;
  corpo.sig = sig;
  return corpo;
}

/**
 * Entrada do painel, sem login proprio. Troca o link do Uppchannel (assinado, ou so com a conta quando a API aceita entrada sem assinatura) por uma sessao (POST /auth/entrar), tira os parametros da barra de enderecos e leva ao painel.
 * Sem parametros: se ja ha sessao, vai ao painel; se nao, "Acesso indisponivel".
 *
 * O link e de uso unico. Por isso: os parametros sao lidos uma vez (estado inicial), a URL e limpa na hora e o POST
 * sai uma unica vez, mesmo com o modo estrito do React (efeito executado duas vezes) e sem cancelar a chamada.
 */
export function PortaEntrada() {
  const router = useRouter();
  const params = useSearchParams();
  const [entrada] = useState(() => lerEntrada(new URLSearchParams(params.toString())));
  const [saiu] = useState(() => params.get('saiu') === '1');
  const [estado, setEstado] = useState<Estado>(() => (entrada === 'invalida' ? 'indisponivel' : 'entrando'));
  const enviado = useRef(false);
  const [contaAtual, setContaAtual] = useState<ContaSessao | null>(null);
  const [motivoTroca, setMotivoTroca] = useState<MotivoTroca>('conta');
  const continuar = useRef<HTMLButtonElement>(null);
  // WCAG 2.4.3: ao aparecer a pergunta, o foco vai para a acao segura (continuar na sessao atual).
  useEffect(() => {
    if (estado === 'trocar-conta') continuar.current?.focus();
  }, [estado]);

  const trocarLink = useCallback(
    async (corpo: CorpoEntrada) => {
      setEstado('entrando');
      try {
        const r = await api.post<RespostaEntrada>('/auth/entrar', corpo);
        router.replace(rotaInicial(r.conta.tipo));
      } catch (e) {
        setEstado(estadoDaFalha(e));
      }
    },
    [router],
  );

  /**
   * Confere a sessao em vigor ANTES de trocar. Falha fechada (SEC-W1): so o 401 significa "sem sessao" e segue para a troca;
   * qualquer outro erro (503, 429, rede) vai para "erro-rede" SEM chamar POST /auth/entrar. "Tentar de novo" refaz a conferencia.
   */
  const conferirETrocar = useCallback(
    async (corpo: CorpoEntrada) => {
      setEstado('entrando');
      let atual: Sessao | null = null;
      try {
        atual = await api.get<Sessao>('/auth/sessao');
      } catch (e) {
        if (!(e instanceof ErroApi && e.status === 401)) {
          setEstado('erro-rede');
          return;
        }
      }
      const motivo = atual ? motivoDaTroca(atual, corpo) : null;
      if (atual && motivo) {
        setMotivoTroca(motivo);
        setContaAtual(atual.conta);
        setEstado('trocar-conta');
        return;
      }
      await trocarLink(corpo);
    },
    [trocarLink],
  );

  useEffect(() => {
    if (typeof entrada === 'object' && entrada !== null) {
      // O link assinado nao pode ficar no historico nem na barra de enderecos. Estado `null`: o roteador do Next nao guarda a URL antiga.
      window.history.replaceState(null, '', window.location.pathname);
      if (enviado.current) return;
      enviado.current = true;
      void conferirETrocar(entrada);
      return;
    }
    if (entrada === 'invalida') {
      window.history.replaceState(window.history.state, '', window.location.pathname);
      return;
    }
    // Sem parametros: reaproveita a sessao que ja existe.
    const ctl = new AbortController();
    api
      .get<Sessao>('/auth/sessao', { sinal: ctl.signal })
      .then((s) => router.replace(rotaInicial(s.conta.tipo)))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setEstado(estadoDaFalha(e));
      });
    return () => ctl.abort();
  }, [entrada, router, conferirETrocar]);

  if (estado === 'trocar-conta' && contaAtual && typeof entrada === 'object' && entrada !== null) {
    return (
      <CascaAutenticacao
        titulo={TEXTO_TROCA[motivoTroca].titulo}
        apoio={motivoTroca === 'conta' ? `Você já está dentro da conta ${contaAtual.nome}. Este acesso é de outra conta.` : `Você já está com uma sessão aberta na conta ${contaAtual.nome}.`}
      >
        <Alerta tom="warning">{TEXTO_TROCA[motivoTroca].aviso}</Alerta>
        <div className="u-stack">
          <Botao ref={continuar} largura="total" tamanho="lg" onClick={() => router.replace(rotaInicial(contaAtual.tipo))}>
            {`Continuar em ${contaAtual.nome}`}
          </Botao>
          <Botao variante="outline-primary" largura="total" tamanho="lg" onClick={() => void trocarLink(entrada)}>
            {motivoTroca === 'conta' ? 'Trocar de conta' : 'Trocar de sessão'}
          </Botao>
        </div>
      </CascaAutenticacao>
    );
  }
  if (estado === 'indisponivel') return <AcessoIndisponivel saiu={saiu && entrada === null} />;
  // Texto aprovado pelo João em 21/12. Sem botao de tentar de novo: o link vale por pouco tempo, e o caminho e abrir outro pelo Uppchannel.
  if (estado === 'aguardar') {
    return (
      <CascaAutenticacao titulo="Muitas entradas seguidas">
        <Alerta tom="info">Aguarde um minuto e abra o painel de novo pelo Uppchannel.</Alerta>
      </CascaAutenticacao>
    );
  }
  if (estado === 'erro-rede') {
    return (
      <CascaAutenticacao titulo="Não foi possível conectar" apoio="O servidor não respondeu agora. Isso costuma passar em instantes.">
        <Alerta tom="danger">Verifique sua conexão e tente de novo. Se continuar, abra o painel de novo pelo Uppchannel.</Alerta>
        <Botao
          variante="outline-primary"
          icone="recarregar"
          onClick={() => {
            if (typeof entrada === 'object' && entrada !== null) void conferirETrocar(entrada);
            else window.location.reload();
          }}
        >
          Tentar de novo
        </Botao>
      </CascaAutenticacao>
    );
  }
  return (
    <CascaAutenticacao titulo="Abrindo seu acesso">
      <div role="status" className="u-stack">
        <span className="u-sr-only">Abrindo o painel</span>
        <Esqueleto altura="1rem" largura="70%" />
        <Esqueleto altura="2.5rem" forma="pilula" />
      </div>
    </CascaAutenticacao>
  );
}
