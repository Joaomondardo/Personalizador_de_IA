'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alerta, AreaTexto, Botao, EstadoErro, Esqueleto, EsqueletoTexto, Selo } from '@/componentes';
import '@/componentes/testar-base.css';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { PERGUNTA_MAX, segundosDeEspera, testarBaseApiDe, type FaixaRelevancia, type RespostaTesteBase, type TipoTrecho, type TrechoTeste } from '../../../_api/testar-base';
import { useAmbienteBases } from './ambiente';

const LIMITE_TRECHO = 300;
const ROTULO_TIPO: Record<TipoTrecho, string> = { documento: 'Documento', link: 'Link', faq: 'Pergunta e resposta' };
const ROTULO_FAIXA: Record<FaixaRelevancia, string> = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
const SELO_FAIXA = { alta: 'ativo', media: 'pendente', baixa: 'inativo' } as const;

interface Turno {
  id: number;
  pergunta: string;
  /** null enquanto espera a resposta. */
  resposta: RespostaTesteBase | null;
}

interface Props {
  baseId: string;
  /** Ids dos itens já carregados pela tela: o link do trecho só aparece se o item estiver aqui. */
  idsItens: ReadonlySet<string>;
  aoVerItem: () => void;
  /** A aba está à vista. O componente fica montado (escondido) fora dela, para não perder a conversa. */
  ativa: boolean;
}

function plural(n: number, um: string, varios: string) {
  return n === 1 ? `1 ${um}` : `${n} ${varios}`;
}

/** Os textos que mudam quando quem testa é a equipe Upp: a cota e a chave são dela, e não há "a Upp" a quem recorrer.
 * Os da Upp foram aprovados pelo João em 21/12. */
interface TextosDoTeste {
  restam: (n: number) => string;
  cota: (limite: number) => string;
  semProvedor: string;
  motorAntigo: string;
}
const TEXTOS_CLIENTE: TextosDoTeste = {
  restam: (n) => (n === 1 ? 'Resta 1 pergunta hoje' : `Restam ${n} perguntas hoje`),
  cota: (limite) => `A cota de perguntas de teste de hoje acabou (${limite} por dia). Ela volta amanhã.`,
  semProvedor: 'Para testar a base, é preciso um provedor de IA com chave. Fale com a Upp.',
  motorAntigo: 'O teste da base ainda não está disponível neste servidor. Avise a Upp.',
};
const TEXTOS_UPP: TextosDoTeste = {
  restam: (n) => (n === 1 ? 'Resta 1 pergunta da Upp hoje nesta empresa' : `Restam ${n} perguntas da Upp hoje nesta empresa`),
  cota: (limite) => `A cota de ${limite} perguntas de teste de base da Upp nesta empresa acabou. Ela volta amanhã.`,
  semProvedor: 'A Upp não tem uma chave de IA ativa para testar a base. Um administrador da Upp pode cadastrar em Provedores.',
  motorAntigo: 'O teste da base ainda não está disponível neste servidor. O motor precisa ser atualizado.',
};

function Trecho({ t, podeVer, aoVerItem }: { t: TrechoTeste; podeVer: boolean; aoVerItem: () => void }) {
  const [aberto, setAberto] = useState(false);
  const longo = t.texto.length > LIMITE_TRECHO;
  const texto = longo && !aberto ? `${t.texto.slice(0, LIMITE_TRECHO).trimEnd()}…` : t.texto;
  const pct = Math.round(Math.min(1, Math.max(0, t.similaridade)) * 100);
  return (
    <li className={`u-tb__trecho${t.usado ? '' : ' u-tb__trecho--descartado'}`}>
      <div className="u-tb__trecho-cab">
        <span className="u-tb__trecho-nome">{t.nome}</span>
        <span className="u-tb__trecho-meta">{ROTULO_TIPO[t.tipo]}</span>
        <Selo status={SELO_FAIXA[t.faixa]}>{`Relevância ${ROTULO_FAIXA[t.faixa]}, ${pct}%`}</Selo>
      </div>
      <p className="u-tb__trecho-texto">{texto}</p>
      <div>
        {longo && (
          <button type="button" className="u-tb__acao" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
            {aberto ? 'Ver menos' : 'Ver mais'}
          </button>
        )}
        {podeVer && (
          <button type="button" className="u-tb__acao" onClick={aoVerItem}>
            Ver na lista de itens
          </button>
        )}
      </div>
    </li>
  );
}

function Resposta({ r, idsItens, aoVerItem }: { r: RespostaTesteBase; idsItens: ReadonlySet<string>; aoVerItem: () => void }) {
  const usados = r.trechos.filter((t) => t.usado);
  const descartados = r.trechos.filter((t) => !t.usado);
  const naUpp = useAmbienteBases().empresa !== null;
  const { tokensEntrada, tokensSaida } = r.consumo;
  const modelo = r.modelo.resposta ?? r.modelo.embedding;
  const lista = (itens: TrechoTeste[]) => (
    <ul className="u-tb__trechos">
      {itens.map((t, i) => (
        <Trecho key={`${t.itemId ?? 'sem-item'}-${i}`} t={t} podeVer={t.itemId !== null && idsItens.has(t.itemId)} aoVerItem={aoVerItem} />
      ))}
    </ul>
  );
  return (
    <div className="u-tb__linha u-tb__linha--base">
      <p className="u-tb__bolha u-tb__bolha--base">{r.resposta}</p>
      {usados.length > 0 && (
        <>
          <p className="u-tb__sub">{plural(usados.length, 'trecho usado', 'trechos usados')}</p>
          {lista(usados)}
        </>
      )}
      {descartados.length > 0 && (
        <details className="u-tb__descartados">
          <summary>{`Trechos descartados por pouca relevância (${descartados.length})`}</summary>
          <p className="u-tb__rodape" style={{ marginBottom: 'var(--up-space-2)' }}>Estes trechos não foram usados na resposta.</p>
          {lista(descartados)}
        </details>
      )}
      <p className="u-tb__rodape">
        {r.demonstracao ? 'Demonstração. ' : ''}
        {modelo ? `Modelo: ${modelo}. ` : ''}
        {/* Consumo em tokens só para a Upp (E7.3). */}
        {naUpp && `Tokens: ${tokensEntrada} de entrada, ${tokensSaida} de saída.`}
      </p>
    </div>
  );
}

export function TestarBase({ baseId, idsItens, aoVerItem, ativa }: Props) {
  const { tratarErro } = useSessao();
  const empresaId = useAmbienteBases().empresa?.id;
  const api = useMemo(() => testarBaseApiDe(empresaId), [empresaId]);
  const textos = empresaId ? TEXTOS_UPP : TEXTOS_CLIENTE;
  const estado = useCarregar((s) => api.estado(baseId, s), [baseId, api]);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [pergunta, setPergunta] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [espera, setEspera] = useState(0);
  const [restante, setRestante] = useState<number | null>(null);
  const proximo = useRef(1);
  const campo = useRef<HTMLTextAreaElement>(null);
  // Base atual, para uma resposta ou erro que chega depois da troca de base não mexer na tela da nova.
  const baseAtual = useRef(baseId);
  baseAtual.current = baseId;
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const jaAtivou = useRef(false);

  // Escondido, o estado pode ter ficado velho (itens processados, cota): ao voltar à aba, atualiza sem piscar.
  useEffect(() => {
    if (!ativa) return;
    if (!jaAtivou.current) {
      jaAtivou.current = true;
      return;
    }
    estadoRef.current.recarregarSilencioso();
  }, [ativa]);

  // A conversa é só da tela e só desta base.
  useEffect(() => {
    setTurnos([]);
    setErro(null);
    setEspera(0);
    setRestante(null);
  }, [baseId]);

  useEffect(() => {
    if (estado.dados) setRestante(estado.dados.restanteHoje);
  }, [estado.dados]);

  useEffect(() => {
    if (espera <= 0) return;
    const t = window.setTimeout(() => setEspera((n) => Math.max(0, n - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [espera]);

  const enviar = useCallback(async () => {
    const texto = pergunta.trim();
    if (!texto || enviando || espera > 0) return;
    const id = proximo.current++;
    setErro(null);
    setEnviando(true);
    setTurnos((t) => [...t, { id, pergunta: texto, resposta: null }]);
    setPergunta('');
    try {
      const r = await api.perguntar(baseId, texto);
      if (baseAtual.current !== baseId) return;
      setTurnos((t) => t.map((x) => (x.id === id ? { ...x, resposta: r } : x)));
      setRestante(r.restanteHoje);
    } catch (e) {
      // A base mudou com a pergunta em andamento: a conversa já é outra, não há o que devolver nem mostrar.
      if (baseAtual.current !== baseId) return;
      // Qualquer erro pode ter mudado a cota (a falha de provedor conta, a de infraestrutura não): confere com a API.
      estadoRef.current.recarregarSilencioso();
      // Falhou: tira a pergunta pendente e devolve o texto ao campo para tentar de novo.
      setTurnos((t) => t.filter((x) => x.id !== id));
      setPergunta(texto);
      if (!tratarErro(e)) {
        const aguardar = segundosDeEspera(e);
        if (aguardar) setEspera(aguardar);
        const codigo = e instanceof ErroApi ? e.codigo : '';
        const status = e instanceof ErroApi ? e.status : 0;
        if (codigo === 'COTA_TESTE_BASE_ATINGIDA') {
          setRestante(0);
          setErro(empresaId ? mensagemDeErro(e) : 'A cota de perguntas de teste de hoje acabou. Ela volta amanhã.');
        } else if (codigo === 'LIMITE_POR_MINUTO') setErro('Você fez muitas perguntas em pouco tempo. Aguarde um instante para continuar.');
        else if (codigo === 'TESTES_SIMULTANEOS') setErro('Há outros testes em andamento. Aguarde um instante e tente de novo.');
        else if (codigo === 'TESTE_EM_ANDAMENTO') setErro('Uma pergunta sua ainda está sendo respondida. Aguarde o fim dela.');
        else if (codigo === 'BASE_SEM_ITENS_PRONTOS' || codigo === 'PROVEDOR_SEM_CHAVE' || codigo === 'BASE_REPROCESSAR') {
          setErro(mensagemDeErro(e));
        } else if (status === 400) setErro(`Escreva uma pergunta de 1 a ${PERGUNTA_MAX} caracteres.`);
        else if (codigo === 'MOTOR_DESATUALIZADO') setErro(textos.motorAntigo);
        else if (status === 503) setErro('Não foi possível consultar a base agora. Tente de novo em instantes.');
        else setErro(mensagemDeErro(e));
      }
    } finally {
      setEnviando(false);
      campo.current?.focus();
    }
  }, [pergunta, enviando, espera, baseId, api, empresaId, textos, tratarErro]);

  if (estado.carregando) {
    return (
      <div className="u-tb" role="status" aria-label="Carregando o teste da base">
        <Esqueleto altura="1.5rem" largura="40%" />
        <EsqueletoTexto linhas={3} />
        <Esqueleto altura="5rem" />
      </div>
    );
  }
  if (estado.erro || !estado.dados) {
    return <EstadoErro aoTentarDeNovo={estado.recarregar} mensagem="Não foi possível carregar o teste desta base. Verifique sua conexão e tente de novo." />;
  }

  const d = estado.dados;
  const restam = restante ?? d.restanteHoje;
  const cotaEsgotada = restam <= 0;
  const naoEntram = d.itens.processando + d.itens.comErro;

  let bloqueio: string | null = null;
  if (d.motivo === 'SEM_ITENS_PRONTOS') bloqueio = 'Esta base ainda não tem conteúdo pronto. Adicione itens e aguarde o processamento para poder testar.';
  else if (d.motivo === 'SEM_PROVEDOR') bloqueio = textos.semProvedor;
  else if (d.motivo === 'REPROCESSAR') bloqueio = 'O conteúdo desta base precisa ser reprocessado antes do teste. Reprocesse a base e tente de novo.';
  else if (!d.disponivel) bloqueio = 'O teste desta base não está disponível agora.';

  const desligado = bloqueio !== null;
  const podeEnviar = !desligado && !cotaEsgotada && pergunta.trim().length > 0 && !enviando && espera === 0;
  const idCampo = `testar-base-${baseId}`;
  const ajudaId = `${idCampo}-ajuda`;

  return (
    <div className="u-tb">
      <div className="u-tb__cabeca">
        <span className="u-tb__restam">{textos.restam(restam)}</span>
        <Botao variante="ghost" tamanho="sm" icone="x" disabled={turnos.length === 0 || enviando} onClick={() => { setTurnos([]); setErro(null); }}>
          Limpar conversa
        </Botao>
      </div>

      <Alerta tom="info">
        A resposta do teste usa só esta base e pode ser diferente do tom do seu agente. Nada do que você escreve aqui fica guardado: a conversa some ao recarregar a página.
        {empresaId && ' Estas perguntas não gastam a cota do cliente.'}
      </Alerta>
      {d.arquivada && <Alerta tom="info" titulo="Esta base está arquivada">Você ainda pode testar o conteúdo dela.</Alerta>}
      {bloqueio && (
        <Alerta tom="warning">
          {bloqueio}
        </Alerta>
      )}
      {!bloqueio && naoEntram > 0 && (
        <Alerta tom="info">
          {naoEntram === 1 ? '1 item ainda não entra no teste' : `${naoEntram} itens ainda não entram no teste`}
          {d.itens.processando > 0 && `, ${d.itens.processando} em processamento`}
          {d.itens.comErro > 0 && `, ${d.itens.comErro} com erro`}. O teste usa só os itens prontos.
        </Alerta>
      )}
      {cotaEsgotada && !desligado && <Alerta tom="warning">{textos.cota(d.limiteDiario)}</Alerta>}

      <div className="u-tb__fio" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversa de teste da base">
        {turnos.length === 0 && <p className="u-tb__vazio">Faça uma pergunta para ver o que a base responde e quais trechos ela encontra.</p>}
        {turnos.map((t) => (
          <div key={t.id} className="u-tb__fio" style={{ minHeight: 0, gap: 'var(--up-space-3)' }}>
            <div className="u-tb__linha u-tb__linha--usuario">
              <p className="u-tb__bolha u-tb__bolha--usuario">{t.pergunta}</p>
            </div>
            {t.resposta ? (
              <Resposta r={t.resposta} idsItens={idsItens} aoVerItem={aoVerItem} />
            ) : (
              <div className="u-tb__linha u-tb__linha--base">
                <p className="u-tb__bolha u-tb__bolha--base" aria-busy="true">Buscando na base...</p>
              </div>
            )}
          </div>
        ))}
      </div>

      {erro && <Alerta tom="danger" aoFechar={() => setErro(null)}>{erro}</Alerta>}

      <form
        className="u-tb__form"
        onSubmit={(e) => {
          e.preventDefault();
          void enviar();
        }}
      >
        <label className="u-tb__rotulo" htmlFor={idCampo}>Pergunta para a base</label>
        <AreaTexto
          id={idCampo}
          ref={campo}
          className="u-tb__campo"
          value={pergunta}
          maxLength={PERGUNTA_MAX}
          disabled={desligado || cotaEsgotada}
          readOnly={enviando}
          aria-describedby={ajudaId}
          placeholder="Ex.: Qual é o prazo de entrega?"
          onChange={(e) => setPergunta(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void enviar();
            }
          }}
        />
        <div className="u-tb__barra">
          <span id={ajudaId} className="u-tb__contagem">{`Enter envia, Shift+Enter quebra a linha. ${pergunta.length} de ${PERGUNTA_MAX} caracteres.`}</span>
          <div className="u-tb__botoes">
            <Botao type="submit" icone="enviar" disabled={!podeEnviar && !enviando} carregando={enviando} textoCarregando="Buscando...">
              {espera > 0 ? `Aguarde ${espera} s` : 'Perguntar'}
            </Botao>
          </div>
        </div>
      </form>
    </div>
  );
}
