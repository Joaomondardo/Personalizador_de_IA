'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { detalhesDe } from '../../../../_api/agentes-http';
import { agentesApi, registrarGravacaoDeSaida, type ConfigAgente, type DetalheAgente, type PerguntaObjetivo, type RespostasObjetivo, type ViolacaoCampo } from '../../../../_api/agentes';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { respostasParaEnviar } from './respostas';
import { CAMPO_PERMISSAO, validarCampo } from './vocabulario';

export type EstadoSalvamento = 'ocioso' | 'pendente' | 'salvando' | 'salvo' | 'erro';

const ATRASO_MS = 800;

/** Texto fixo para campo recusado como "nao reconhecido" (oculto ao cliente): nao ha o que corrigir na tela. */
const MENSAGEM_RECARREGAR = 'Não foi possível salvar. Recarregue a página.';

function campoNaoReconhecido(e: unknown): boolean {
  return e instanceof ErroApi && e.status === 400 && e.codigo === 'DADOS_INVALIDOS' && e.campos.some((c) => /não reconhecido/i.test(c.mensagem));
}

function definirCaminho(config: ConfigAgente, campo: string, valor: unknown): ConfigAgente {
  const [secao, nome] = campo.split('.') as [keyof ConfigAgente, string];
  const atual = (config[secao] ?? {}) as Record<string, unknown>;
  return { ...config, [secao]: { ...atual, [nome]: valor } } as ConfigAgente;
}

interface Opcoes {
  agenteId: string;
  /** Detalhe carregado: o hook adota `config` e `revisaoRascunho` dele na primeira carga e a cada `aplicar`. */
  inicial: DetalheAgente;
  /** Chamado depois de cada gravacao confirmada (para atualizar estado, pendencias e validacao). */
  aoSalvo: () => void;
}

/**
 * Autosalvamento do rascunho. Cada alteracao entra no valor local na hora (nunca se perde o que foi digitado) e
 * vai para o servidor ~800 ms depois da ultima, so os campos alterados, com `revisaoBase`. Todas as gravacoes
 * passam por uma fila unica: o contador de revisao nao tem corrida nem entre campos nem com os vinculos de base.
 */
export function useRascunho({ agenteId, inicial, aoSalvo }: Opcoes) {
  const { tratarErro } = useSessao();
  const [config, setConfig] = useState<ConfigAgente>(inicial.config);
  const [estado, setEstado] = useState<EstadoSalvamento>('ocioso');
  const [salvoEm, setSalvoEm] = useState<Date | null>(null);
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [conflito, setConflito] = useState(false);
  const [diasComFaixasJuntadas, setDiasComFaixasJuntadas] = useState<number[]>([]);

  const revisao = useRef(inicial.revisaoRascunho);
  const pendentes = useRef<Record<string, unknown>>({});
  // As respostas do objetivo que o servidor tem e as que estão a caminho. A tela não serve para saber: ela guarda também a que não vale.
  const respostasSalvas = useRef<RespostasObjetivo>(inicial.config.objetivo?.respostas ?? {});
  const respostasACaminho = useRef<RespostasObjetivo | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const emVoo = useRef(0);
  // So campos que o perfil libera para edicao vao ao servidor (campo oculto ou so de leitura nunca sai daqui).
  const permissoesRef = useRef(inicial.perfil.permissoes);
  permissoesRef.current = inicial.perfil.permissoes;
  // O horário da equipe não tem folha de permissão: vale para quem edita o rascunho (a tela só chama `alterar` nesse caso).
  const podeGravar = useCallback((campo: string) => campo.startsWith('horarios.') || permissoesRef.current[CAMPO_PERMISSAO[campo] ?? campo] === 'edicao', []);
  const conflitoRef = useRef(false);
  const errosRef = useRef(errosCampo);
  errosRef.current = errosCampo;
  const jaSalvou = useRef(false);
  const aoSalvoRef = useRef(aoSalvo);
  aoSalvoRef.current = aoSalvo;
  const tratarErroRef = useRef(tratarErro);
  tratarErroRef.current = tratarErro;

  const executar = useCallback(<T,>(tarefa: () => Promise<T>): Promise<T> => {
    const p = fila.current.then(tarefa, tarefa);
    fila.current = p.catch(() => undefined);
    return p;
  }, []);

  const descarregar = useCallback((): Promise<void> => {
    window.clearTimeout(timer.current);
    return executar(async () => {
      if (conflitoRef.current) return;
      const patch = Object.fromEntries(Object.entries(pendentes.current).filter(([k]) => podeGravar(k)));
      if (Object.keys(patch).length === 0) {
        pendentes.current = {};
        // Nada a enviar (ex.: o valor digitado era invalido): nao deixa o indicador preso em "a salvar".
        setEstado((e) => (e !== 'pendente' ? e : Object.keys(errosRef.current).length ? 'erro' : jaSalvou.current ? 'salvo' : 'ocioso'));
        return;
      }
      pendentes.current = {};
      respostasACaminho.current = patch['objetivo.respostas'] as RespostasObjetivo | undefined;
      emVoo.current += 1;
      setEstado('salvando');
      setErroGeral(null);
      try {
        const r = await agentesApi.alterarRascunho(agenteId, patch, revisao.current);
        revisao.current = r.revisao;
        respostasSalvas.current = r.config.objetivo?.respostas ?? {};
        // O que o servidor ajusta sozinho ao gravar outro campo entra na tela na hora, se o cliente não mexeu nele nesse meio tempo:
        // escolher o objetivo pode ligar uma ação (SDR: "registrar no CRM" liga "Criar card no CRM") e a mensagem de problema em branco
        // volta ao texto padrão do modelo (QA de 21/12, achados 3 e 9).
        const doServidor: Array<[string, unknown]> = [];
        if ('objetivo.id' in patch && !('habilidades.ativas' in patch) && r.config.habilidades?.ativas) doServidor.push(['habilidades.ativas', r.config.habilidades.ativas]);
        if (typeof patch['problemas.mensagem'] === 'string' && !patch['problemas.mensagem'].trim() && r.config.problemas?.mensagem) doServidor.push(['problemas.mensagem', r.config.problemas.mensagem]);
        // Faixas do horário da equipe: o servidor junta as que se sobrepõem ou se encostam; a tela mostra o resultado e avisa.
        if ('horarios.faixas' in patch) {
          doServidor.push(['horarios.faixas', r.config.horarios?.faixas ?? []]);
          setDiasComFaixasJuntadas(r.diasComFaixasJuntadas ?? []);
        }
        const adotar = doServidor.filter(([campo]) => !(campo in pendentes.current));
        if (adotar.length) setConfig((c) => adotar.reduce((acc, [campo, valor]) => definirCaminho(acc, campo, valor), c));
        jaSalvou.current = true;
        setSalvoEm(new Date());
        // Campo recusado antes segue sem gravar: enquanto houver erro de campo, nao se diz "Salvo".
        setEstado(Object.keys(pendentes.current).length ? 'pendente' : Object.keys(errosRef.current).length ? 'erro' : 'salvo');
        aoSalvoRef.current();
      } catch (e) {
        // O valor digitado continua na tela. Devolve o patch para a fila, sem sobrescrever o que foi digitado depois.
        pendentes.current = { ...patch, ...pendentes.current };
        if (tratarErroRef.current(e)) {
          setEstado('erro');
          return;
        }
        if (e instanceof ErroApi && e.codigo === 'RASCUNHO_DESATUALIZADO') {
          conflitoRef.current = true;
          setConflito(true);
          setEstado('erro');
          return;
        }
        if (campoNaoReconhecido(e)) {
          // Sem laco de tentativas: o que foi recusado nao volta para a fila.
          pendentes.current = {};
          setErroGeral(MENSAGEM_RECARREGAR);
          setEstado('erro');
          return;
        }
        const invalidos: Record<string, string> = {};
        if (e instanceof ErroApi && e.status === 400) for (const c of e.campos) invalidos[c.campo] = c.mensagem;
        const bloqueados = detalhesDe<{ violacoes?: ViolacaoCampo[] }>(e)?.violacoes;
        if (bloqueados) for (const v of bloqueados) invalidos[v.campo] = v.mensagem;
        const chaves = Object.keys(invalidos).filter((k) => k in pendentes.current);
        if (chaves.length > 0) {
          for (const k of chaves) delete pendentes.current[k];
          setErrosCampo((a) => ({ ...a, ...invalidos }));
          setErroGeral('Alguns campos não foram salvos. Corrija os campos destacados.');
          setEstado('erro');
          // O que estava certo no mesmo envio segue para o servidor.
          if (Object.keys(pendentes.current).length) void descarregar();
          return;
        }
        setErroGeral(mensagemDeErro(e));
        setEstado('erro');
      } finally {
        emVoo.current -= 1;
        respostasACaminho.current = undefined;
      }
    });
  }, [agenteId, executar, podeGravar]);

  const agendar = useCallback(
    (imediato: boolean) => {
      window.clearTimeout(timer.current);
      if (conflitoRef.current) return;
      setEstado('pendente');
      timer.current = window.setTimeout(() => void descarregar(), imediato ? 150 : ATRASO_MS);
    },
    [descarregar],
  );

  const alterar = useCallback(
    (campo: string, valor: unknown, opcoes?: { imediato?: boolean; enviar?: unknown }) => {
      if (!podeGravar(campo)) return;
      setConfig((c) => definirCaminho(c, campo, valor));
      const problema = validarCampo(campo, opcoes && 'enviar' in opcoes ? opcoes.enviar : valor);
      setErrosCampo((a) => {
        if (!(campo in a) && !problema) return a;
        const { [campo]: _antigo, ...resto } = a;
        return problema ? { ...resto, [campo]: problema } : resto;
      });
      if (problema) {
        delete pendentes.current[campo];
        if (Object.keys(pendentes.current).length === 0) {
          window.clearTimeout(timer.current);
          setEstado('erro');
        }
        return;
      }
      pendentes.current[campo] = opcoes && 'enviar' in opcoes ? opcoes.enviar : valor;
      agendar(Boolean(opcoes?.imediato));
    },
    [agendar, podeGravar],
  );

  /** Altera varios campos num unico envio (ex.: trocar o provedor reajusta modelo e esforco). */
  const alterarVarios = useCallback(
    (todos: Record<string, unknown>, opcoes?: { imediato?: boolean }) => {
      const campos = Object.fromEntries(Object.entries(todos).filter(([k]) => podeGravar(k)));
      if (Object.keys(campos).length === 0) return;
      setConfig((c) => Object.entries(campos).reduce((acc, [k, v]) => definirCaminho(acc, k, v), c));
      setErrosCampo((a) => {
        const resto = { ...a };
        for (const k of Object.keys(campos)) delete resto[k];
        return resto;
      });
      Object.assign(pendentes.current, campos);
      agendar(Boolean(opcoes?.imediato));
    },
    [agendar, podeGravar],
  );

  /** Respostas do objetivo: a tela fica com tudo o que a pessoa fez; para o servidor vai só o que ele aceita (`respostasParaEnviar`). */
  const alterarRespostas = useCallback(
    (perguntas: readonly PerguntaObjetivo[], respostas: RespostasObjetivo, imediato: boolean) => {
      const esperando = pendentes.current['objetivo.respostas'] as RespostasObjetivo | undefined;
      const enviar = respostasParaEnviar(perguntas, respostas, respostasACaminho.current ?? respostasSalvas.current, esperando);
      alterar('objetivo.respostas', respostas, { enviar, imediato });
    },
    [alterar],
  );

  /** Grava os vinculos de base na mesma fila dos campos. Devolve o agente atualizado; erros sobem para a tela. */
  const salvarConhecimento = useCallback(
    async (vinculos: Array<{ baseId: string; revisaoId?: string }>): Promise<DetalheAgente> => {
      await descarregar();
      return executar(async () => {
        if (conflitoRef.current) throw new ErroApi(409, 'RASCUNHO_DESATUALIZADO', 'Este agente foi alterado por outra pessoa. Recarregue para ver a versão mais recente.');
        setEstado('salvando');
        try {
          const r = await agentesApi.alterarConhecimento(agenteId, vinculos, revisao.current);
          revisao.current = r.revisao;
          setSalvoEm(new Date());
          setEstado('salvo');
          aoSalvoRef.current();
          return r.agente;
        } catch (e) {
          if (e instanceof ErroApi && e.codigo === 'RASCUNHO_DESATUALIZADO') {
            conflitoRef.current = true;
            setConflito(true);
          }
          setEstado('erro');
          if (campoNaoReconhecido(e)) throw new ErroApi(400, 'DADOS_INVALIDOS', MENSAGEM_RECARREGAR);
          throw e;
        }
      });
    },
    [agenteId, descarregar, executar],
  );

  /** Adota um detalhe novo (recarregar depois de conflito, restauracao). Descarta o que estava local. */
  const aplicar = useCallback((d: DetalheAgente) => {
    window.clearTimeout(timer.current);
    pendentes.current = {};
    conflitoRef.current = false;
    revisao.current = d.revisaoRascunho;
    respostasSalvas.current = d.config.objetivo?.respostas ?? {};
    setConfig(d.config);
    setConflito(false);
    setErrosCampo({});
    setErroGeral(null);
    setEstado('ocioso');
  }, []);

  const tentarDeNovo = useCallback(() => {
    // Sem nada a reenviar, o que impede de salvar e o campo destacado: a explicacao fica.
    if (Object.keys(pendentes.current).length === 0 && Object.keys(errosRef.current).length > 0) return;
    setErroGeral(null);
    void descarregar();
  }, [descarregar]);

  // A internet voltou: o que ficou sem gravar por falha de rede tenta de novo sozinho.
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  useEffect(() => {
    const aoVoltar = () => {
      if (estadoRef.current === 'erro' && Object.keys(pendentes.current).length > 0 && !conflitoRef.current) {
        setErroGeral(null);
        void descarregar();
      }
    };
    window.addEventListener('online', aoVoltar);
    return () => window.removeEventListener('online', aoVoltar);
  }, [descarregar]);

  const haNaoSalvo = estado === 'pendente' || estado === 'salvando' || estado === 'erro';

  // Alerta ao fechar a aba com alteracoes ainda nao gravadas.
  useEffect(() => {
    if (!haNaoSalvo) return;
    const aviso = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [haNaoSalvo]);

  // Ao sair da tela, o que estava esperando o atraso vai para o servidor.
  useEffect(
    () => () => {
      if (Object.keys(pendentes.current).length) registrarGravacaoDeSaida(agenteId, descarregar());
    },
    [descarregar, agenteId],
  );

  /** Revisao do rascunho que esta tela conhece (a que a publicacao confere no servidor). */
  const revisaoAtual = useCallback(() => revisao.current, []);

  return { revisaoAtual, diasComFaixasJuntadas, config, estado, salvoEm, errosCampo, erroGeral, conflito, alterar, alterarVarios, alterarRespostas, salvarConhecimento, descarregar, tentarDeNovo, aplicar, haNaoSalvo };
}
