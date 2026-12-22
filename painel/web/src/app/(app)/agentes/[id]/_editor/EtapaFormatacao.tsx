'use client';

import { useEffect, useRef, useState } from 'react';
import { Alerta, Alternador, AreaTexto, BloqueadoPelaUpp, Botao, Campo, Cartao, Entrada, ModalConfirmacao, Select } from '@/componentes';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { ATRASO_MAX_SEGUNDOS, LIMITE_TOKENS_MAX, LIMITE_TOKENS_MIN, LIMITE_TOKENS_PADRAO, envioDeSegundos, opcoesAtraso, rotuloAtraso, segundosDoEnvio } from '../../../../_api/formatacao';
import { Grupo, ValorLeitura, useApresentacao } from './Campos';
import { BlocoModeloIA, BlocosAjustesIA } from './EtapaIA';
import { useEditor } from './contexto';
import { ROTULO_CAMPO, descreverValor } from './vocabulario';

function Fixo({ campo, texto, rotulo, ajuda }: { campo: string; texto: string; rotulo?: string; ajuda?: string }) {
  const modo = useApresentacao(campo);
  const r = rotulo ?? ROTULO_CAMPO[campo];
  if (modo === 'bloqueado') return <BloqueadoPelaUpp rotulo={r} valor={texto} ajuda={ajuda} />;
  return <ValorLeitura rotulo={r} valor={texto} ajuda={ajuda} />;
}

function ModeloFormatacao() {
  const { config, alterar, provedores, podeEditar, errosCampo, pendenciaDoCampo } = useEditor();
  const { empresa } = useAmbienteAgentes();
  const modo = useApresentacao('formatacao.modelo');
  const provId = config.ia?.provedorId ?? '';
  const prov = (provedores.dados ?? []).find((p) => p.id === provId);
  const valor = config.formatacao?.modelo ?? '';
  const edita = modo === 'edicao';
  const tentou = useRef<string>('');

  // Pre-preenche so quando o valor esta VAZIO, ha provedor e a lista carregou sem erro. Valor salvo que sumiu do catalogo
  // permanece (aparece como indisponivel, com aviso) e nunca e regravado aqui.
  // Na Area da Upp nada e gravado sozinho: quem so olha nao pode deixar alteracao no agente do cliente.
  const listaPronta = !provedores.carregando && !provedores.erro && provedores.dados !== null;
  useEffect(() => {
    if (empresa || !edita || !podeEditar || !prov || !listaPronta || valor) return;
    const alvo = prov.modelos.find((m) => m.formatacao)?.id ?? null;
    if (!alvo) return;
    const chave = `${prov.id}|${alvo}`;
    if (tentou.current === chave) return;
    tentou.current = chave;
    alterar('formatacao.modelo', alvo, { imediato: true });
  }, [empresa, edita, podeEditar, prov, listaPronta, valor, alterar]);

  if (modo === 'oculto') return null;
  const rotulo = ROTULO_CAMPO['formatacao.modelo'];
  if (!edita) {
    const nome = prov?.modelos.find((m) => m.id === valor)?.nome ?? valor;
    return <Fixo campo="formatacao.modelo" texto={nome || 'Não informado'} />;
  }
  if (!provId || (!provedores.carregando && !prov && !provedores.erro)) {
    return (
      <Campo rotulo={rotulo} obrigatorio erro={errosCampo['formatacao.modelo'] ?? pendenciaDoCampo('formatacao.modelo')}>
        <Alerta tom="info" titulo="Escolha o provedor de IA primeiro">
          Os modelos de formatação vêm do mesmo provedor do agente. Escolha o provedor no bloco Modelo de IA, acima.
        </Alerta>
      </Campo>
    );
  }
  const modelos = [...(prov?.modelos ?? [])].sort((a, b) => Number(Boolean(b.formatacao)) - Number(Boolean(a.formatacao)));
  const naLista = modelos.some((m) => m.id === valor);
  const indisponivel = listaPronta && Boolean(valor) && !naLista;
  const opcoes = modelos.map((m) => ({ valor: m.id, rotulo: m.nome, descricao: m.formatacao ? 'Recomendado para formatar' : undefined }));
  if (valor && !naLista && listaPronta) opcoes.push({ valor, rotulo: valor, descricao: 'Não está mais disponível neste provedor' });
  return (
    <Campo rotulo={rotulo} obrigatorio erro={errosCampo['formatacao.modelo'] ?? pendenciaDoCampo('formatacao.modelo') ?? (indisponivel ? `O modelo salvo (${valor}) não está mais disponível neste provedor. Escolha outro.` : undefined)} ajuda="Um segundo modelo, do mesmo provedor do agente, divide a resposta em mensagens curtas, no estilo de uma conversa.">
      <Select
        valor={valor}
        placeholder="Escolha o modelo"
        carregando={provedores.carregando}
        erroCarregar={provedores.erro ? 'Não foi possível carregar os modelos.' : null}
        aoTentarDeNovo={provedores.recarregar}
        textoVazio="Este provedor não tem modelos disponíveis."
        opcoes={opcoes}
        aoMudar={(v) => alterar('formatacao.modelo', v || null, { imediato: true })}
      />
    </Campo>
  );
}

function Instrucoes() {
  const { agente, config, alterar, limite, errosCampo, pendenciaDoCampo } = useEditor();
  const modo = useApresentacao('formatacao.instrucoes');
  const [confirmando, setConfirmando] = useState(false);
  if (modo === 'oculto') return null;
  const padrao = agente.constantes?.instrucoesFormatacaoPadrao ?? '';
  const v = config.formatacao?.instrucoes ?? { ativas: false, texto: '' };
  const rotulo = ROTULO_CAMPO['formatacao.instrucoes'];
  const ajuda = 'Define as instruções adicionais de formatação que devem ser aplicadas à resposta.';
  if (modo !== 'edicao') return <Fixo campo="formatacao.instrucoes" texto={v.ativas && v.texto.trim() ? v.texto : 'Instruções padrão do sistema'} rotulo="Instruções de formatação" />;
  const max = limite('formatacao.instrucoes') ?? 3000;
  const texto = v.texto;
  // Perfil com limite menor que o padrao: o servidor recusaria o texto inteiro, entao o padrao entra cortado e a tela avisa.
  const padraoCabe = padrao.slice(0, max);
  const padraoCortado = padrao.length > max;
  const igualAoPadrao = padrao !== '' && texto === padraoCabe;
  return (
    <Cartao nivel={3}>
      <div className="u-stack">
        <Alternador
          marcado={v.ativas}
          aoMudar={(a) => alterar('formatacao.instrucoes', { ativas: a, texto: a && !v.texto.trim() ? padraoCabe : v.texto }, { imediato: true })}
          rotulo={rotulo}
          descricao={ajuda}
        />
        {v.ativas ? (
          <>
            <Campo rotulo="Instruções de formatação" erro={errosCampo['formatacao.instrucoes'] ?? pendenciaDoCampo('formatacao.instrucoes')} contador={{ atual: texto.length, max }}>
              <AreaTexto rows={14} value={texto} onChange={(e) => alterar('formatacao.instrucoes', { ...v, texto: e.target.value })} />
            </Campo>
            {padraoCortado && (
              <Alerta tom="warning" titulo="O texto padrão não cabe no limite do seu perfil">
                O padrão tem {padrao.length.toLocaleString('pt-BR')} caracteres e o limite é {max.toLocaleString('pt-BR')}. Ele foi cortado no limite: revise o final do texto ou escreva as suas próprias instruções.
              </Alerta>
            )}
            {padrao && (
              <div>
                <Botao variante="outline-primary" tamanho="sm" icone="recarregar" disabled={igualAoPadrao} onClick={() => setConfirmando(true)}>
                  Restaurar instruções padrão
                </Botao>
              </div>
            )}
            <ModalConfirmacao
              aberto={confirmando}
              aoFechar={() => setConfirmando(false)}
              titulo="Restaurar as instruções padrão?"
              descricao="O texto que você escreveu será trocado pelo texto padrão. Você ainda pode editar depois."
              destrutivo={false}
              rotuloConfirmar="Restaurar"
              aoConfirmar={() => {
                alterar('formatacao.instrucoes', { ativas: true, texto: padraoCabe }, { imediato: true });
                setConfirmando(false);
              }}
            />
          </>
        ) : (
          padrao && (
            <details className="u-agente-padrao">
              <summary>Ver as instruções padrão que estão valendo</summary>
              <pre className="u-agente-leitura">{padrao}</pre>
            </details>
          )
        )}
      </div>
    </Cartao>
  );
}

function CampoInteiro({ valor, aoMudar, rotulo, erro, ajuda }: { valor: number; aoMudar: (n: number) => void; rotulo: string; erro?: string; ajuda: string }) {
  const [texto, setTexto] = useState(String(valor));
  // O erro de faixa so aparece depois de a pessoa sair do campo ou parar de digitar por um instante.
  const [mostrarErro, setMostrarErro] = useState(false);
  const espera = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(espera.current), []);
  useEffect(() => {
    if (Number(texto) !== valor) setTexto(String(valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
  return (
    <Campo rotulo={rotulo} erro={mostrarErro ? erro : undefined} ajuda={ajuda}>
      <Entrada
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={texto}
        onBlur={() => {
          window.clearTimeout(espera.current);
          setMostrarErro(true);
        }}
        onChange={(e) => {
          const t = e.target.value.replace(/\D/g, '').slice(0, 6);
          setTexto(t);
          setMostrarErro(false);
          window.clearTimeout(espera.current);
          espera.current = window.setTimeout(() => setMostrarErro(true), 900);
          aoMudar(t === '' ? 0 : Number(t));
        }}
      />
    </Campo>
  );
}

function LimiteTokens() {
  const { config, alterar, errosCampo, pendenciaDoCampo } = useEditor();
  const modo = useApresentacao('formatacao.limiteTokens');
  if (modo === 'oculto') return null;
  const v = config.formatacao?.limiteTokens ?? { ativo: false, valor: LIMITE_TOKENS_PADRAO };
  if (modo !== 'edicao') return <Fixo campo="formatacao.limiteTokens" texto={descreverValor('formatacao.limiteTokens', v)} />;
  const rotulo = ROTULO_CAMPO['formatacao.limiteTokens'];
  return (
    <Cartao nivel={3}>
      <div className="u-stack">
        <Alternador
          marcado={v.ativo}
          aoMudar={(a) => alterar('formatacao.limiteTokens', { ativo: a, valor: v.valor >= LIMITE_TOKENS_MIN ? v.valor : LIMITE_TOKENS_PADRAO }, { imediato: true })}
          rotulo={rotulo}
          descricao={v.ativo ? undefined : 'Desligado: sem limite de tamanho por mensagem.'}
        />
        {v.ativo && (
          <CampoInteiro
            rotulo="Limite de tokens"
            valor={v.valor}
            erro={errosCampo['formatacao.limiteTokens'] ?? pendenciaDoCampo('formatacao.limiteTokens')}
            ajuda={`De ${LIMITE_TOKENS_MIN} a ${LIMITE_TOKENS_MAX.toLocaleString('pt-BR')}. Valores baixos geram respostas mais curtas e rápidas, mas a mensagem pode ser interrompida antes de terminar.`}
            aoMudar={(n) => alterar('formatacao.limiteTokens', { ativo: true, valor: n })}
          />
        )}
      </div>
    </Cartao>
  );
}

function Digitacao() {
  const { config, alterar } = useEditor();
  const modo = useApresentacao('ia.envio');
  if (modo === 'oculto') return null;
  const segundos = segundosDoEnvio(config.ia?.envio);
  if (modo !== 'edicao') return <Fixo campo="ia.envio" texto={rotuloAtraso(segundos)} />;
  return (
    <Campo
      rotulo={ROTULO_CAMPO['ia.envio']}
      ajuda={`Defina um atraso em segundos antes do envio de cada resposta para simular o tempo de digitação humano e tornar a conversa mais natural${segundos > ATRASO_MAX_SEGUNDOS ? '' : '.'}${segundos > ATRASO_MAX_SEGUNDOS ? `. O valor atual (${segundos} segundos) é antigo: se você escolher outra opção, não será possível voltar a ele.` : ''}`}
    >
      <Select valor={String(segundos)} opcoes={opcoesAtraso(segundos)} aoMudar={(v) => alterar('ia.envio', envioDeSegundos(Number(v || 0)), { imediato: true })} />
    </Campo>
  );
}

/** Etapa "IA e formatacao": o modelo de formatacao depende do provedor, entao os dois ficam juntos. */
export function EtapaFormatacao() {
  const { nivel } = useEditor();
  const verFormatacao = ['formatacao.modelo', 'formatacao.instrucoes', 'formatacao.limiteTokens', 'ia.envio'].some((c) => nivel(c) !== 'oculto');
  return (
    <div className="u-agente-etapa">
      <BlocoModeloIA />
      {verFormatacao && (
        <Grupo titulo="Formatação da mensagem" descricao="Como a resposta do agente é dividida e organizada em mensagens, e o ritmo de envio.">
          <ModeloFormatacao />
          <Instrucoes />
          <LimiteTokens />
          <Digitacao />
        </Grupo>
      )}
      <BlocosAjustesIA />
    </div>
  );
}
