'use client';

import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { AreaTexto, BloqueadoPelaUpp, Botao, Campo, Entrada } from '@/componentes';
import { milhar } from '@/lib/formatar';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { useEditor } from './contexto';
import { LIMITE_FIXO_TEXTO, tamanhoComoAApi } from './troca-tom';
import { ROTULO_CAMPO, lerCampo } from './vocabulario';

/** Valor sem edicao porque o agente esta arquivado. Nao diz "Definido pela Upp": o motivo e outro. */
export function ValorLeitura({ rotulo, valor, ajuda }: { rotulo: string; valor: ReactNode; ajuda?: ReactNode }) {
  const vazio = valor === undefined || valor === null || valor === '';
  return (
    <div className="u-field">
      <span className="u-label">{rotulo}</span>
      <div className={vazio ? 'u-agente-leitura u-agente-leitura--vazio' : 'u-agente-leitura'}>{vazio ? 'Não informado' : valor}</div>
      {ajuda && <p className="u-help">{ajuda}</p>}
    </div>
  );
}

/** Resolve como um campo se apresenta: oculto (null), bloqueado pela Upp, so leitura ou editavel. */
export function useApresentacao(campo: string): 'oculto' | 'bloqueado' | 'leitura' | 'edicao' {
  const { nivel, podeEditar } = useEditor();
  const n = nivel(campo);
  if (n === 'oculto') return 'oculto';
  // So quem pode editar sabe que o campo e da Upp. Agente arquivado ve o valor sem esse rotulo: o motivo e outro.
  if (n === 'leitura') return podeEditar ? 'bloqueado' : 'leitura';
  return podeEditar ? 'edicao' : 'leitura';
}

interface PropsTexto {
  campo: string;
  multilinha?: boolean;
  linhas?: number;
  ajuda?: ReactNode;
  placeholder?: string;
  obrigatorio?: boolean;
  rotulo?: string;
  /** Aviso local, mostrado no campo quando nao ha erro nem pendencia da API. */
  aviso?: string;
  /** A área de texto (só com `multilinha`), para quem precisa do cursor. */
  refArea?: Ref<HTMLTextAreaElement>;
}

export function CampoTexto({ campo, multilinha, linhas = 3, ajuda, placeholder, obrigatorio, rotulo: rotuloProp, aviso, refArea }: PropsTexto) {
  const { config, alterar, errosCampo, limite, pendenciaDoCampo, consumo } = useEditor();
  const { empresa } = useAmbienteAgentes();
  const modo = useApresentacao(campo);
  if (modo === 'oculto') return null;
  const rotulo = rotuloProp ?? ROTULO_CAMPO[campo] ?? campo;
  // Tokens do campo (estimativa da API, do texto já salvo): só para os textos longos que entram na conta do consumo por mensagem, e só a Upp vê.
  const tokens = empresa ? consumo.dados?.porCampo[campo] : undefined;
  const ajudaComTokens = tokens && tokens > 0 ? <>{ajuda}{ajuda ? ' ' : ''}Cerca de {milhar(tokens)} tokens (estimativa).</> : ajuda;
  const valor = String(lerCampo(config, campo) ?? '');
  if (modo === 'bloqueado') return <BloqueadoPelaUpp rotulo={rotulo} valor={valor || 'Não informado'} ajuda={ajuda} />;
  if (modo === 'leitura') return <ValorLeitura rotulo={rotulo} valor={valor} ajuda={ajuda} />;
  const max = limite(campo);
  return (
    <Campo rotulo={rotulo} obrigatorio={obrigatorio} erro={errosCampo[campo] ?? pendenciaDoCampo(campo) ?? aviso} ajuda={ajudaComTokens} contador={max ? { atual: LIMITE_FIXO_TEXTO[campo] ? tamanhoComoAApi(valor) : valor.length, max } : undefined}>
      {multilinha ? (
        <AreaTexto ref={refArea} value={valor} rows={linhas} placeholder={placeholder} onChange={(e) => alterar(campo, e.target.value)} />
      ) : (
        <Entrada value={valor} placeholder={placeholder} autoComplete="off" onChange={(e) => alterar(campo, e.target.value)} />
      )}
    </Campo>
  );
}

interface PropsLista {
  campo: string;
  ajuda?: ReactNode;
  rotuloAdicionar: string;
  placeholderItem?: string;
  rotuloItem: string;
  /** Sem o botão de adicionar (os itens já escritos seguem editáveis e removíveis). `aviso` diz por quê. */
  semAdicionar?: boolean;
  aviso?: ReactNode;
}

/** Lista de textos curtos (temas a evitar, regras): uma linha por item, com adicionar e remover. */
export function CampoLista({ campo, ajuda, rotuloAdicionar, placeholderItem, rotuloItem, semAdicionar, aviso }: PropsLista) {
  const { config, alterar, errosCampo, pendenciaDoCampo } = useEditor();
  const modo = useApresentacao(campo);
  const itens = (lerCampo(config, campo) as string[] | undefined) ?? [];
  // Teclado: adicionar leva o foco ao campo novo; remover devolve o foco ao botao de adicionar (nao ao topo da pagina).
  const area = useRef<HTMLFieldSetElement>(null);
  const foco = useRef<'novo' | 'adicionar' | null>(null);
  useEffect(() => {
    if (foco.current === 'novo') area.current?.querySelector<HTMLInputElement>('.u-agente-lista__linha:last-of-type input')?.focus();
    if (foco.current === 'adicionar') area.current?.querySelector<HTMLButtonElement>('[data-adicionar]')?.focus();
    foco.current = null;
  }, [itens.length]);
  if (modo === 'oculto') return null;
  const rotulo = ROTULO_CAMPO[campo] ?? campo;
  if (modo === 'bloqueado' || modo === 'leitura') {
    const valor = itens.length ? (
      <ul className="u-agente-lista-leitura">
        {itens.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    ) : undefined;
    return modo === 'bloqueado' ? <BloqueadoPelaUpp rotulo={rotulo} valor={valor ?? 'Nenhum item'} ajuda={ajuda} /> : <ValorLeitura rotulo={rotulo} valor={valor} ajuda={ajuda} />;
  }
  const enviar = (l: string[]) => ({ enviar: l.map((t) => t.trim()).filter(Boolean) });
  const erro = errosCampo[campo] ?? pendenciaDoCampo(campo);
  return (
    <fieldset className="u-agente-lista" ref={area}>
      <legend className="u-label">{rotulo}</legend>
      {ajuda && <p className="u-help u-agente-lista__ajuda">{ajuda}</p>}
      {itens.length === 0 && <p className="u-agente-lista__vazio">Nenhum item ainda.</p>}
      {itens.map((t, i) => (
        <div key={i} className="u-agente-lista__linha">
          <Entrada
            aria-label={`${rotuloItem} ${i + 1}`}
            value={t}
            placeholder={placeholderItem}
            autoComplete="off"
            invalido={t.length > 300 || (Boolean(erro) && !itens.some((x) => x.length > 300))}
            onChange={(e) => {
              const novo = itens.map((x, j) => (j === i ? e.target.value : x));
              alterar(campo, novo, enviar(novo));
            }}
          />
          <Botao
            soIcone
            icone="lixeira"
            variante="ghost"
            aria-label={`Remover ${rotuloItem.toLowerCase()} ${i + 1}`}
            onClick={() => {
              const novo = itens.filter((_, j) => j !== i);
              foco.current = 'adicionar';
              alterar(campo, novo, { ...enviar(novo), imediato: true });
            }}
          />
        </div>
      ))}
      {erro && (
        <p className="u-error" role="alert">
          {erro}
        </p>
      )}
      {semAdicionar && aviso && <p className="u-help u-agente-lista__ajuda">{aviso}</p>}
      {!semAdicionar && (
        <Botao variante="outline-primary" tamanho="sm" icone="mais" data-adicionar="" onClick={() => { foco.current = 'novo'; alterar(campo, [...itens, ''], enviar(itens)); }}>
          {rotuloAdicionar}
        </Botao>
      )}
    </fieldset>
  );
}

/** Cabecalho de grupo dentro de uma etapa. */
export function Grupo({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <section className="u-agente-grupo">
      <h3 className="u-agente-grupo__titulo">{titulo}</h3>
      {descricao && <p className="u-agente-grupo__desc">{descricao}</p>}
      {children}
    </section>
  );
}
