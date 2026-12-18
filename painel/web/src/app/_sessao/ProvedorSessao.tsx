'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Botao, BotaoLink, EsqueletoPagina, EstadoErro, EstadoSemPermissao, Modal } from '@/componentes';
import { ativoEm } from '@/componentes/MenuConta';
import { ErroApi, api } from '@/lib/api';
import { ehContaUpp, type Sessao } from '../_tipos/acesso';
import { temAcessoUpp } from './permissoes';
import { SemAcessoAdministrativo } from './SemAcessoAdministrativo';

interface ContextoSessao {
  sessao: Sessao;
  /** Encerra a sessao no servidor e mostra a tela de saida. */
  sair: () => Promise<void>;
  saindo: boolean;
  /** Chame quando uma chamada da API devolver 401: mostra o aviso de sessao expirada. */
  marcarExpirada: () => void;
  /** Atalho: trata o erro de uma chamada; devolve true se era 401 (e ja mostrou o aviso). */
  tratarErro: (erro: unknown) => boolean;
}

const Contexto = createContext<ContextoSessao | null>(null);

export function useSessao(): ContextoSessao {
  const c = useContext(Contexto);
  if (!c) throw new Error('useSessao precisa de <ProvedorSessao> acima na arvore.');
  return c;
}

/** Telas comuns que a conta Upp tambem abre (catalogo global). Todas as outras telas de cliente mandam a Upp para as empresas. */
const ROTAS_DO_CATALOGO_GLOBAL = ['/habilidades', '/provedores'];

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'ok'; sessao: Sessao }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'sem-sessao' };

interface Props {
  /** cliente: telas da empresa (a conta Upp so passa nas do catalogo global). upp: so a conta Upp, a conta cliente ve "Sem permissao". */
  area: 'cliente' | 'upp';
  children: (sessao: Sessao) => ReactNode;
}

export function ProvedorSessao({ area, children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });
  const [expirada, setExpirada] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    setEstado({ tipo: 'carregando' });
    api
      .get<Sessao>('/auth/sessao', { sinal: ctl.signal })
      .then((sessao) => setEstado({ tipo: 'ok', sessao }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        if (e instanceof ErroApi && e.status === 401) {
          // Sem login proprio: quem nao tem sessao cai na tela "Acesso indisponivel".
          setEstado({ tipo: 'sem-sessao' });
          router.replace('/');
          return;
        }
        setEstado({ tipo: 'erro', mensagem: e instanceof ErroApi ? e.message : 'Algo deu errado. Tente novamente em instantes.' });
      });
    return () => ctl.abort();
  }, [router, tentativa]);

  const sair = useCallback(async () => {
    setSaindo(true);
    try {
      await api.post('/auth/logout');
    } catch {
      // Mesmo com falha de rede, a pessoa sai da tela; o cookie expira no servidor.
    }
    router.replace('/?saiu=1');
  }, [router]);

  const marcarExpirada = useCallback(() => setExpirada(true), []);
  const tratarErro = useCallback((erro: unknown) => {
    if (erro instanceof ErroApi && erro.status === 401) {
      setExpirada(true);
      return true;
    }
    return false;
  }, []);

  const valor = useMemo<ContextoSessao | null>(
    () => (estado.tipo === 'ok' ? { sessao: estado.sessao, sair, saindo, marcarExpirada, tratarErro } : null),
    [estado, sair, saindo, marcarExpirada, tratarErro],
  );

  // A conta Upp nao abre telas de dado de cliente: fora do catalogo global, vai para as empresas (antes de qualquer chamada).
  const upp = estado.tipo === 'ok' && ehContaUpp(estado.sessao);
  // Conta Upp sem papel administrativo (lista positiva em permissoes.ts): nenhuma tela da Upp renderiza, entao nenhuma rota administrativa e chamada.
  const uppSemAcesso = estado.tipo === 'ok' && upp && !temAcessoUpp(estado.sessao);
  const uppForaDoLugar = area === 'cliente' && upp && !uppSemAcesso && !ROTAS_DO_CATALOGO_GLOBAL.some((r) => ativoEm(pathname, r));
  useEffect(() => {
    if (uppForaDoLugar) router.replace('/upp/empresas');
  }, [uppForaDoLugar, router]);

  if (estado.tipo === 'carregando' || estado.tipo === 'sem-sessao' || uppForaDoLugar) return <EsqueletoPagina rotulo="Carregando sua sessão" />;
  if (estado.tipo === 'erro') {
    return (
      <div className="u-page">
        <EstadoErro titulo="Não foi possível abrir o painel" mensagem={estado.mensagem} aoTentarDeNovo={() => setTentativa((n) => n + 1)} />
      </div>
    );
  }
  if (!valor) return null;

  const { sessao } = estado;
  if (area === 'upp' && !upp) {
    return (
      <div className="u-page">
        <EstadoSemPermissao acao={<BotaoLink href="/agentes" variante="outline-primary">Voltar para os agentes</BotaoLink>} />
      </div>
    );
  }

  return (
    <Contexto.Provider value={valor}>
      {uppSemAcesso ? <SemAcessoAdministrativo sessao={sessao} aoSair={() => void sair()} saindo={saindo} /> : children(sessao)}
      <Modal
        aberto={expirada}
        aoFechar={() => undefined}
        bloqueado
        titulo="Sua sessão terminou"
        descricao="Por segurança, o acesso ao painel dura algumas horas. Para continuar, abra o painel de novo pelo Uppchannel. O que você já salvou continua guardado."
        rodape={<Botao onClick={() => router.replace('/')}>Entendi</Botao>}
      >
        <p>Se você estava editando algo sem salvar, essas alterações podem não ter sido guardadas.</p>
      </Modal>
    </Contexto.Provider>
  );
}
