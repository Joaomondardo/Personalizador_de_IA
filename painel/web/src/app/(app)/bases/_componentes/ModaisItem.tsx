'use client';

import { useEffect, useRef, useState } from 'react';
import { Alerta, AreaTexto, Botao, Campo, Entrada, Gaveta, Icone, Modal, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { formatarBytes } from '@/lib/formatar';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import type { ItemBase } from '../../../_api/bases';
import { useAmbienteBases } from './ambiente';
import { ImpactoDaBase } from './ImpactoDaBase';

/** Limite padrao do servidor (UPLOAD_MAX_MB). Se o servidor tiver outro valor, a mensagem dele aparece no erro 413. */
const EXTENSOES = ['.pdf', '.txt', '.md', '.csv', '.json', '.xml', '.yaml', '.yml', '.log', '.rtf', '.svg', '.docx', '.pptx', '.xlsx', '.ods', '.epub', '.png', '.jpg', '.jpeg'];
const LIMITE_MB = 20;
const LIMITE_BYTES = LIMITE_MB * 1024 * 1024;

function mensagemUpload(e: unknown): string {
  if (e instanceof ErroApi) {
    if (e.codigo === 'ARQUIVO_NAO_SUPORTADO') return 'Formato não aceito. Envie PDF, Word, PowerPoint, planilha, texto ou imagem PNG ou JPG.';
    if (e.codigo === 'ARQUIVO_MUITO_GRANDE') return `${e.message} Envie um arquivo menor ou divida o conteúdo em partes.`;
  }
  return mensagemDeErro(e);
}

interface PropsAdicionar {
  aberto: boolean;
  aoFechar: () => void;
  baseId: string;
  /** Chamado depois de aceito pelo servidor (o item nasce Processando). */
  aoAdicionado: (item: ItemBase) => void;
  /** Card da base do agente (E3) que vai receber o item; ausente = item livre. */
  card?: CardDoItem | null;
}

/** Card que recebe o item: so o id (vai para a API) e o titulo (aparece no modal). */
export interface CardDoItem {
  id: string;
  titulo: string;
}

/** Aviso do card no topo do modal: o cliente sabe para onde vai o conteudo. */
function AvisoCard({ card }: { card?: CardDoItem | null }) {
  if (!card) return null;
  return <Alerta tom="info">Este conteúdo vai para o card <strong>{card.titulo}</strong>.</Alerta>;
}

export function ModalDocumento({ aberto, aoFechar, baseId, aoAdicionado, card }: PropsAdicionar) {
  const { tratarErro } = useSessao();
  const { api } = useAmbienteBases();
  const toast = useToast();
  const entrada = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [progresso, setProgresso] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (aberto) {
      setArquivo(null);
      setProgresso(null);
      setErro(null);
      setArrastando(false);
    }
  }, [aberto]);

  const enviando = progresso !== null;

  function escolher(f: File | null | undefined) {
    if (!f) return;
    setErro(null);
    const nome = f.name.toLowerCase();
    if (!EXTENSOES.some((e) => nome.endsWith(e))) {
      setArquivo(null);
      setErro('Formato não aceito. Envie PDF, Word, PowerPoint, planilha, texto ou imagem PNG ou JPG.');
      return;
    }
    if (f.size > LIMITE_BYTES) {
      setArquivo(null);
      setErro(`O arquivo tem ${formatarBytes(f.size)} e passa do limite de ${LIMITE_MB} MB. Envie um arquivo menor.`);
      return;
    }
    if (f.size === 0) {
      setArquivo(null);
      setErro('O arquivo está vazio.');
      return;
    }
    setArquivo(f);
  }

  async function enviar() {
    if (!arquivo) return;
    setErro(null);
    setProgresso(0);
    try {
      const r = await api.enviarDocumento(baseId, arquivo, setProgresso, card?.id);
      toast.sucesso('Documento enviado. Ele aparece como "Processando" até ficar pronto para o agente.');
      aoAdicionado(r.item);
    } catch (e) {
      if (!tratarErro(e)) setErro(mensagemUpload(e));
    } finally {
      setProgresso(null);
    }
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      bloqueado={enviando}
      tamanho="md"
      titulo="Enviar documento"
      descricao={`PDF, Word, PowerPoint, planilhas, textos e imagens (PNG, JPG), de até ${LIMITE_MB} MB por arquivo.`}
      rodape={
        <>
          <Botao variante="secondary" onClick={aoFechar} disabled={enviando}>Cancelar</Botao>
          <Botao onClick={enviar} disabled={!arquivo} carregando={enviando} textoCarregando="Enviando...">Enviar</Botao>
        </>
      }
    >
      <div className="u-stack">
        <AvisoCard card={card} />
        <ImpactoDaBase baseId={baseId} />
        <Alerta tom="info">Imagens e PDF escaneado são lidos por IA. Evite enviar dados pessoais sensíveis.</Alerta>
        {erro && <Alerta tom="danger">{erro}</Alerta>}
        <div
          className={['u-dropzone', arrastando ? 'u-dropzone--ativa' : '', erro ? 'u-dropzone--erro' : ''].filter(Boolean).join(' ')}
          onDragOver={(e) => { e.preventDefault(); if (!enviando) setArrastando(true); }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => { e.preventDefault(); setArrastando(false); if (!enviando) escolher(e.dataTransfer.files[0]); }}
        >
          <Icone nome="arquivo" tamanho={32} />
          {arquivo ? (
            <>
              <span className="u-dropzone__titulo">{arquivo.name}</span>
              <span>{formatarBytes(arquivo.size)}</span>
            </>
          ) : (
            <>
              <span className="u-dropzone__titulo">Arraste o arquivo para cá</span>
              <span>ou escolha um arquivo do seu computador</span>
            </>
          )}
          {enviando && (
            <div className="u-progress" role="progressbar" aria-label="Progresso do envio" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progresso ?? 0}>
              <div className="u-progress__barra" style={{ width: `${progresso ?? 0}%` }} />
            </div>
          )}
          {enviando && <span aria-live="polite">{progresso}% enviado</span>}
          <input ref={entrada} type="file" accept={EXTENSOES.join(',')} className="u-sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = ''; }} />
          <Botao variante="outline-primary" tamanho="sm" icone="mais" disabled={enviando} onClick={() => entrada.current?.click()}>
            {arquivo ? 'Escolher outro arquivo' : 'Escolher arquivo'}
          </Botao>
        </div>
      </div>
    </Modal>
  );
}

export function ModalLink({ aberto, aoFechar, baseId, aoAdicionado, card }: PropsAdicionar) {
  const { tratarErro } = useSessao();
  const { api } = useAmbienteBases();
  const toast = useToast();
  const [url, setUrl] = useState('');
  const [titulo, setTitulo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [erroUrl, setErroUrl] = useState<string | null>(null);

  useEffect(() => {
    if (aberto) {
      setUrl('');
      setTitulo('');
      setErro(null);
      setErroUrl(null);
    }
  }, [aberto]);

  const campos = errosPorCampo(erro);
  const ehLinkInvalido = erro instanceof ErroApi && erro.codigo === 'LINK_INVALIDO';
  const msgUrl = erroUrl ?? campos.url ?? (ehLinkInvalido ? (erro as ErroApi).message : undefined);
  const geral = erro && !msgUrl && Object.keys(campos).length === 0 ? mensagemDeErro(erro) : null;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) {
      setErroUrl('Informe o endereço do link.');
      return;
    }
    setErroUrl(null);
    setSalvando(true);
    setErro(null);
    try {
      const r = await api.adicionarLink(baseId, { url: url.trim(), titulo: titulo.trim() || undefined, ...(card ? { cardId: card.id } : {}) });
      toast.sucesso('Link adicionado. Vamos ler a página e avisar quando estiver pronta.');
      aoAdicionado(r.item);
    } catch (err) {
      if (!tratarErro(err)) setErro(err);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      bloqueado={salvando}
      tamanho="md"
      titulo="Adicionar link"
      descricao="Use uma página pública, que abra sem login. Páginas privadas ou da rede interna não funcionam."
      rodape={
        <>
          <Botao variante="secondary" onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form="form-link" carregando={salvando} textoCarregando="Adicionando...">Adicionar link</Botao>
        </>
      }
    >
      <form id="form-link" onSubmit={enviar} noValidate>
        {card && <div style={{ marginBottom: 'var(--up-space-4)' }}><AvisoCard card={card} /></div>}
        <ImpactoDaBase baseId={baseId} />
        {geral && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="danger">{geral}</Alerta></div>}
        <Campo rotulo="Endereço do link" obrigatorio erro={msgUrl}>
          <Entrada type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.suaempresa.com.br/ajuda" autoComplete="off" />
        </Campo>
        <Campo rotulo="Título" opcional erro={campos.titulo} contador={{ atual: titulo.length, max: 200 }} ajuda="Se ficar em branco, usamos o título da própria página.">
          <Entrada value={titulo} onChange={(e) => setTitulo(e.target.value)} autoComplete="off" />
        </Campo>
      </form>
    </Modal>
  );
}

export interface RevisaoCriada {
  id: string;
  numero: number;
}

interface PropsFaq {
  aberto: boolean;
  aoFechar: () => void;
  baseId: string;
  /** Com `item`: edita (a API devolve um item novo com outro id). */
  item?: ItemBase | null;
  /** `revisao`: a revisão da base que este salvamento criou. */
  aoSalvo: (novo: ItemBase, anteriorId: string | null, revisao: RevisaoCriada) => void;
  /** Card que recebe a pergunta nova (E3). Na edicao nao e usado: o item mantem o card dele. */
  card?: CardDoItem | null;
  /** Substitui o envio da pergunta nova (o editor do agente cria a base só quando a primeira resposta é salva). Sem ele, vai para `baseId`. */
  criarItem?: (corpo: { pergunta: string; resposta: string; cardId?: string }) => Promise<{ item: ItemBase; revisao: RevisaoCriada }>;
}

function useFormularioFaq({ aberto, baseId, item, aoSalvo, card, criarItem }: PropsFaq) {
  const { tratarErro } = useSessao();
  const { api } = useAmbienteBases();
  const toast = useToast();
  const [pergunta, setPergunta] = useState('');
  const [resposta, setResposta] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [local, setLocal] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!aberto) return;
    setPergunta(item?.pergunta ?? '');
    setResposta(item?.resposta ?? '');
    setErro(null);
    setLocal({});
  }, [aberto, item]);

  const campos = { ...errosPorCampo(erro), ...Object.fromEntries(Object.entries(local).filter(([, v]) => v)) };
  const sujo = pergunta !== (item?.pergunta ?? '') || resposta !== (item?.resposta ?? '');
  const geral = erro && Object.keys(errosPorCampo(erro)).length === 0 ? mensagemDeErro(erro) : null;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const novo: Record<string, string> = {};
    if (!pergunta.trim()) novo.pergunta = 'Escreva a pergunta.';
    if (!resposta.trim()) novo.resposta = 'Escreva a resposta.';
    setLocal(novo);
    if (Object.keys(novo).length) return;
    setSalvando(true);
    setErro(null);
    try {
      const corpo = { pergunta: pergunta.trim(), resposta: resposta.trim() };
      const novo = { ...corpo, ...(card ? { cardId: card.id } : {}) };
      const r = item ? await api.editarFaq(baseId, item.id, corpo) : criarItem ? await criarItem(novo) : await api.adicionarFaq(baseId, novo);
      toast.sucesso(item ? 'Pergunta atualizada. Ela volta a aparecer como "Pronto" em instantes.' : 'Pergunta adicionada.');
      aoSalvo(r.item, item?.id ?? null, r.revisao);
    } catch (err) {
      if (!tratarErro(err)) setErro(err);
    } finally {
      setSalvando(false);
    }
  }

  const corpo = (
    <form id="form-faq" onSubmit={salvar} noValidate>
      {!item && card && <div style={{ marginBottom: 'var(--up-space-4)' }}><AvisoCard card={card} /></div>}
      {/* Sem `baseId`, a base ainda vai ser criada: não há agente para conferir. */}
      {baseId && <ImpactoDaBase baseId={baseId} />}
      {geral && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="danger">{geral}</Alerta></div>}
      <Campo rotulo="Pergunta" obrigatorio erro={campos.pergunta} contador={{ atual: pergunta.length, max: 500 }}>
        <AreaTexto value={pergunta} onChange={(e) => { setPergunta(e.target.value); setLocal((l) => ({ ...l, pergunta: '' })); }} rows={2} placeholder="Ex.: Qual é o prazo de entrega?" />
      </Campo>
      <Campo rotulo="Resposta" obrigatorio erro={campos.resposta} contador={{ atual: resposta.length, max: 5000 }} ajuda="Escreva do jeito que o agente deve responder ao cliente.">
        <AreaTexto value={resposta} onChange={(e) => { setResposta(e.target.value); setLocal((l) => ({ ...l, resposta: '' })); }} rows={7} placeholder="Ex.: A entrega leva até 3 dias úteis após a confirmação do pagamento." />
      </Campo>
    </form>
  );
  return { corpo, salvando, sujo };
}

/** Fechar (Esc, X ou Cancelar) com texto digitado pede confirmacao: nao se perde pergunta e resposta por um toque errado. */
export function fecharComConfirmacao(sujo: boolean, salvando: boolean, aoFechar: () => void) {
  return () => {
    if (!salvando && sujo && !window.confirm('Descartar o que você escreveu?')) return;
    aoFechar();
  };
}

export function ModalFaq(props: PropsFaq) {
  const { corpo, salvando, sujo } = useFormularioFaq(props);
  const fechar = fecharComConfirmacao(sujo, salvando, props.aoFechar);
  return (
    <Modal
      aberto={props.aberto}
      aoFechar={fechar}
      bloqueado={salvando}
      tamanho="md"
      titulo="Adicionar pergunta e resposta"
      rodape={
        <>
          <Botao variante="secondary" onClick={fechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form="form-faq" carregando={salvando} textoCarregando="Salvando...">Adicionar</Botao>
        </>
      }
    >
      {corpo}
    </Modal>
  );
}

export function GavetaFaq(props: PropsFaq) {
  const { corpo, salvando, sujo } = useFormularioFaq(props);
  const fechar = fecharComConfirmacao(sujo, salvando, props.aoFechar);
  return (
    <Gaveta
      aberto={props.aberto}
      aoFechar={fechar}
      bloqueado={salvando}
      titulo="Editar pergunta e resposta"
      descricao="Ao salvar, criamos uma nova revisão da base."
      rodape={
        <>
          <Botao variante="secondary" onClick={fechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form="form-faq" carregando={salvando} textoCarregando="Salvando...">Salvar</Botao>
        </>
      }
    >
      {corpo}
    </Gaveta>
  );
}
