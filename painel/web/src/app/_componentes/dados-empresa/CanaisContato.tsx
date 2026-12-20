'use client';

import { useId, useState } from 'react';
import { Botao, Campo, Entrada } from '@/componentes';
import type { CanaisEmpresa, EnderecoEmpresa } from '../../_api/empresas';
import { canaisVaziosNaTela, linhasDosCanais, mascaraCep, mascaraTelefone, MAXIMO_OUTRAS_REDES, normalizarInstagram } from './canais';
import { TEXTOS_CANAIS as T } from './textos';

interface Props {
  /** Na tela nunca e `null`: sem canais, os campos vazios. */
  valor: CanaisEmpresa | null;
  aoMudar: (canais: CanaisEmpresa) => void;
  podeEditar: boolean;
  /** Erros da API por campo (`canais.telefone`, `canais.endereco.cep`, `canais.outras.0.link`...). */
  erros: Record<string, string>;
}

type CampoSimples = 'telefone' | 'whatsapp' | 'email' | 'site' | 'instagram' | 'facebook' | 'tiktok' | 'linkedin';

/**
 * Canais de contato da empresa (Frente H, item 2): telefone e WhatsApp, e-mail e site, endereco em partes, Instagram, Facebook, TikTok,
 * LinkedIn e ate 3 outras redes. Todos opcionais, cada um no seu campo. O agente passa esses canais quando o contato pede.
 */
export function CanaisContato({ valor, aoMudar, podeEditar, erros }: Props) {
  const tituloId = useId();
  const [instagramTocado, setInstagramTocado] = useState(false);
  const c = valor ?? canaisVaziosNaTela();
  const mudar = (parcial: Partial<CanaisEmpresa>) => aoMudar({ ...c, ...parcial });
  const mudarEndereco = (campo: keyof EnderecoEmpresa, v: string) => mudar({ endereco: { ...c.endereco, [campo]: v } });

  const simples = (campo: CampoSimples, rotulo: string, extra: { ajuda?: string; tipo?: string; modo?: 'tel' | 'email' | 'url'; mascara?: (v: string) => string; placeholder?: string; normalizar?: (v: string) => string | null; mensagemInvalido?: string; tocado?: boolean; aoSair?: () => void } = {}) => (
    <Campo rotulo={rotulo} opcional ajuda={extra.ajuda} erro={erros[`canais.${campo}`] ?? (extra.normalizar && extra.tocado && extra.normalizar(c[campo]) === null ? extra.mensagemInvalido : undefined)}>
      <Entrada
        onBlur={extra.normalizar ? () => {
          extra.aoSair?.();
          const n = extra.normalizar!(c[campo]);
          if (n !== null && n !== c[campo]) mudar({ [campo]: n });
        } : undefined}
        value={c[campo]}
        onChange={(e) => mudar({ [campo]: extra.mascara ? extra.mascara(e.target.value) : e.target.value })}
        readOnly={!podeEditar}
        type={extra.tipo ?? 'text'}
        inputMode={extra.modo}
        placeholder={extra.placeholder}
        autoComplete="off"
      />
    </Campo>
  );

  const endereco = (campo: keyof EnderecoEmpresa, rotulo: string, extra: { mascara?: (v: string) => string; max?: number; modo?: 'numeric'; placeholder?: string } = {}) => (
    <Campo rotulo={rotulo} opcional erro={erros[`canais.endereco.${campo}`]}>
      <Entrada
        value={c.endereco[campo]}
        onChange={(e) => mudarEndereco(campo, extra.mascara ? extra.mascara(e.target.value) : e.target.value)}
        readOnly={!podeEditar}
        maxLength={extra.max}
        inputMode={extra.modo}
        placeholder={extra.placeholder}
        autoComplete="off"
      />
    </Campo>
  );

  if (!podeEditar) {
    const linhas = valor ? linhasDosCanais(valor) : [];
    return (
      <section className="u-horario" aria-labelledby={tituloId}>
        <h3 id={tituloId} className="u-horario__titulo">
          {T.titulo}
        </h3>
        {linhas.length ? (
          <ul className="u-horario__resumo">
            {linhas.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ) : (
          <p>{T.nenhum}</p>
        )}
      </section>
    );
  }

  return (
    <section className="u-horario" aria-labelledby={tituloId}>
      <div>
        <h3 id={tituloId} className="u-horario__titulo">
          {T.titulo}
        </h3>
        <p className="u-apoio">{T.ajuda}</p>
      </div>

      <div className="u-canais__grade">
        {simples('telefone', T.telefone, { modo: 'tel', mascara: mascaraTelefone, placeholder: '(11) 3333-4444' })}
        {simples('whatsapp', T.whatsapp, { modo: 'tel', mascara: mascaraTelefone, placeholder: '(11) 98888-7777' })}
        {simples('email', T.email, { tipo: 'email', modo: 'email', placeholder: 'contato@empresa.com.br' })}
        {simples('site', T.site, { modo: 'url', placeholder: 'www.empresa.com.br' })}
      </div>

      <fieldset className="u-canais__grupo">
        <legend className="u-canais__legenda">{T.endereco}</legend>
        <div className="u-canais__grade">
          {endereco('rua', T.rua)}
          {endereco('numero', T.numero)}
          {endereco('complemento', T.complemento)}
          {endereco('bairro', T.bairro)}
          {endereco('cidade', T.cidade)}
          {endereco('uf', T.uf, { mascara: (v) => v.replace(/[^a-z]/gi, '').toUpperCase(), max: 2, placeholder: 'SP' })}
          {endereco('cep', T.cep, { mascara: mascaraCep, modo: 'numeric', placeholder: '01001-000' })}
        </div>
      </fieldset>

      <fieldset className="u-canais__grupo">
        <legend className="u-canais__legenda">{T.redes}</legend>
        <div className="u-canais__grade">
          {simples('instagram', 'Instagram', { modo: 'url', placeholder: 'instagram.com/empresa', normalizar: normalizarInstagram, mensagemInvalido: T.instagramInvalido, tocado: instagramTocado, aoSair: () => setInstagramTocado(true) })}
          {simples('facebook', 'Facebook', { modo: 'url', placeholder: 'facebook.com/empresa' })}
          {simples('tiktok', 'TikTok', { modo: 'url', placeholder: 'tiktok.com/@empresa' })}
          {simples('linkedin', 'LinkedIn', { modo: 'url', placeholder: 'linkedin.com/company/empresa' })}
        </div>
        {c.outras.map((o, i) => (
          <div key={i} className="u-canais__outra">
            <Campo rotulo={T.outraNome(i + 1)} erro={erros[`canais.outras.${i}.nome`]}>
              <Entrada value={o.nome} onChange={(e) => mudar({ outras: c.outras.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)) })} placeholder="YouTube" autoComplete="off" />
            </Campo>
            <Campo rotulo={T.outraLink(i + 1)} erro={erros[`canais.outras.${i}.link`]}>
              <Entrada value={o.link} onChange={(e) => mudar({ outras: c.outras.map((x, j) => (j === i ? { ...x, link: e.target.value } : x)) })} inputMode="url" placeholder="youtube.com/@empresa" autoComplete="off" />
            </Campo>
            <Botao soIcone variante="ghost" tamanho="sm" icone="x" aria-label={T.removerOutra(i + 1)} onClick={() => mudar({ outras: c.outras.filter((_, j) => j !== i) })} />
          </div>
        ))}
        {erros['canais.outras'] && <p className="u-error">{erros['canais.outras']}</p>}
        {c.outras.length < MAXIMO_OUTRAS_REDES && (
          <div>
            <Botao variante="ghost" tamanho="sm" icone="mais" onClick={() => mudar({ outras: [...c.outras, { nome: '', link: '' }] })}>
              {T.adicionarOutra}
            </Botao>
          </div>
        )}
      </fieldset>
    </section>
  );
}
