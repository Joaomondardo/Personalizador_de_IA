'use client';

import { useEffect, useState } from 'react';
import { useCarregar } from '@/lib/usarCarregar';
import { provedoresApi, type ProvedorAdmin } from '../../../../_api/provedores';

import { Alternador, AreaTexto, Botao, CaixaSelecao, Campo, Cartao, Entrada, Select } from '@/componentes';
import { LIMITE_TOKENS_MAX, LIMITE_TOKENS_MIN, LIMITE_TOKENS_PADRAO, envioDeSegundos, opcoesAtraso, segundosDoEnvio, type EnvioConfig } from '../../../../_api/formatacao';
import type { Habilidade } from '../../../../_api/habilidades';
import { LIMITE_DETALHES_OBJETIVO, ROTULO_CAMPO, SECOES_PERFIL, type DefinicaoPerfil, type ModeloPerfil } from '../../../../_api/perfis';
import type { Erros, Mudar } from './abas-simples';
import { tamanhoTexto } from '@/lib/formatar';

type Reg = Record<string, unknown>;

function ler(padroes: Reg, campo: string): unknown {
  const [s, n] = campo.split('.');
  const sec = padroes[s];
  return sec && typeof sec === 'object' ? (sec as Reg)[n] : undefined;
}

function gravar(padroes: Reg, campo: string, valor: unknown): Reg {
  const [s, n] = campo.split('.');
  const sec = padroes[s] && typeof padroes[s] === 'object' ? (padroes[s] as Reg) : {};
  return { ...padroes, [s]: { ...sec, [n]: valor } };
}

const ENUMS: Record<string, Array<{ valor: string; rotulo: string }>> = {
  'memoria.modo': [{ valor: 'sessao', rotulo: 'Só durante o atendimento' }, { valor: 'contato', rotulo: 'Por contato, durante 30 dias' }],
  'ia.esforco': [{ valor: 'low', rotulo: 'Baixo' }, { valor: 'medium', rotulo: 'Médio' }, { valor: 'high', rotulo: 'Alto' }],
};



/** Texto livre enquanto digita ("0," nao some no meio); so envia ao pai um numero valido ou null quando vazio. */
function CampoTemperatura({ rotulo, erro, valor, aoMudar }: { rotulo: string; erro?: string; valor: unknown; aoMudar: (v: unknown) => void }) {
  const doValor = (v: unknown) => (typeof v === 'number' ? String(v).replace('.', ',') : '');
  const [texto, setTexto] = useState(doValor(valor));
  const converter = (t: string): number | null | undefined => {
    if (t.trim() === '') return null;
    const n = Number(t.trim().replace(',', '.'));
    return Number.isFinite(n) ? Math.round(n * 10) / 10 : undefined;
  };
  useEffect(() => {
    const atual = converter(texto);
    if (atual !== undefined && atual !== (typeof valor === 'number' ? valor : null)) setTexto(doValor(valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
  return (
    <Campo rotulo={rotulo} erro={erro ?? (texto.trim() !== '' && converter(texto) === undefined ? 'Use um número de 0 a 1, por exemplo 0,7.' : undefined)} ajuda="De 0 (restrito) a 1 (criativo), em passos de 0,1. Vazio usa o padrão do modelo. Só vale para modelos sem raciocínio.">
      <Entrada
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          const n = converter(e.target.value);
          // Texto que nao e numero segue como esta: o servidor recusa e a tela mostra o erro no campo, em vez de salvar o valor antigo.
          aoMudar(n !== undefined ? n : e.target.value);
        }}
      />
    </Campo>
  );
}

function CampoPadrao({ campo, tipo, valor, aoMudar, erro, habilidades, limite, catalogoConduta, catalogoTons, provedores, provedorEscolhido, objetivos }: { objetivos?: Array<{ id: string; titulo: string }>; provedores?: ProvedorAdmin[]; provedorEscolhido?: string | null; catalogoConduta?: Array<{ id: string; texto: string }>; catalogoTons?: Array<{ chave: string; rotulo: string }>; limite?: number; campo: string; tipo: string; valor: unknown; aoMudar: (v: unknown) => void; erro?: string; habilidades: Habilidade[] }) {
  const rotulo = ROTULO_CAMPO[campo] ?? campo;
  // Objetivo padrao (DEV-364): so um da lista de objetivos deste perfil (aba Catalogo); o cliente pode trocar na etapa "Quem e o agente".
  if (campo === 'objetivo.id' && objetivos) {
    const atual = typeof valor === 'string' ? valor : '';
    const opcoes = objetivos.filter((o) => o.id.trim() !== '').map((o) => ({ valor: o.id, rotulo: o.titulo || o.id }));
    return <Campo rotulo={rotulo} erro={erro} ajuda="Objetivo já escolhido nos agentes novos deste perfil. Com um objetivo só no catálogo, ele já vem escolhido."><Select valor={atual} aoMudar={(v) => aoMudar(v === '' ? null : v)} opcoes={opcoes} opcaoVazia="Sem objetivo padrão" placeholder="Sem objetivo padrão" /></Campo>;
  }
  // Provedor e modelo padrao saem da lista real: texto livre deixava salvar um provedor que nao existe.
  if (campo === 'ia.provedorId' && provedores) {
    const atual = typeof valor === 'string' ? valor : '';
    const opcoes = provedores.filter((p) => p.ativo || p.id === atual).map((p) => ({ valor: p.id, rotulo: p.nome }));
    if (atual && !opcoes.some((o) => o.valor === atual)) opcoes.push({ valor: atual, rotulo: 'Provedor que não existe mais' });
    return <Campo rotulo={rotulo} erro={erro} ajuda="Os agentes novos deste perfil começam com este provedor."><Select valor={atual} aoMudar={(v) => aoMudar(v === '' ? null : v)} opcoes={opcoes} opcaoVazia="Sem provedor padrão" placeholder="Sem provedor padrão" /></Campo>;
  }
  if (campo === 'ia.modelo' && provedores) {
    const atual = typeof valor === 'string' ? valor : '';
    const prov = provedores.find((p) => p.id === provedorEscolhido);
    if (!prov) return <Campo rotulo={rotulo} erro={erro} ajuda="Escolha antes o provedor padrão."><Select valor="" aoMudar={() => undefined} opcoes={[]} placeholder="Escolha o provedor primeiro" desabilitado /></Campo>;
    const opcoes = prov.modelos.map((m) => ({ valor: m.id, rotulo: m.nome }));
    if (atual && !opcoes.some((o) => o.valor === atual)) opcoes.push({ valor: atual, rotulo: `${atual} (não existe neste provedor)` });
    return <Campo rotulo={rotulo} erro={erro} ajuda="Modelo usado nos agentes novos deste perfil."><Select valor={atual} aoMudar={(v) => aoMudar(v)} opcoes={opcoes} placeholder="Escolha o modelo" /></Campo>;
  }
  // Modelo de formatacao padrao: mesma lista do provedor padrao (antes era texto livre, e os agentes nasciam sem ele e com pendencia).
  if (campo === 'formatacao.modelo' && provedores) {
    const atual = typeof valor === 'string' ? valor : '';
    const prov = provedores.find((p) => p.id === provedorEscolhido);
    if (!prov) return <Campo rotulo={rotulo} erro={erro} ajuda="Escolha antes o provedor padrão."><Select valor="" aoMudar={() => undefined} opcoes={[]} placeholder="Escolha o provedor primeiro" desabilitado /></Campo>;
    const modelos = [...prov.modelos].sort((a, b) => Number(b.formatacao) - Number(a.formatacao));
    const opcoes = modelos.map((m) => ({ valor: m.id, rotulo: m.nome, descricao: m.formatacao ? 'Recomendado para formatar' : undefined }));
    if (atual && !opcoes.some((o) => o.valor === atual)) opcoes.push({ valor: atual, rotulo: `${atual} (não existe neste provedor)`, descricao: undefined });
    return <Campo rotulo={rotulo} erro={erro} ajuda="Modelo que divide a resposta em mensagens curtas nos agentes novos deste perfil. Sem padrão, o agente novo nasce com essa pendência."><Select valor={atual} aoMudar={(v) => aoMudar(v === '' ? null : v)} opcoes={opcoes} opcaoVazia="Sem modelo padrão" placeholder="Sem modelo padrão" /></Campo>;
  }
  if (campo === 'ia.temperatura') return <CampoTemperatura rotulo={rotulo} erro={erro} valor={valor} aoMudar={aoMudar} />;
  if (campo === 'regras.conduta') {
    if (!catalogoConduta || catalogoConduta.length === 0) return <p className="u-help">{rotulo}: o catálogo de regras ainda não foi informado pela API.</p>;
    // Sem valor definido, todas as regras comecam ligadas.
    const ligadas = Array.isArray(valor) ? (valor as string[]) : catalogoConduta.map((r) => r.id);
    return (
      <fieldset style={{ border: 0, padding: 0, margin: '0 0 var(--up-space-4)', minWidth: 0 }}>
        <legend className="u-label" style={{ padding: 0 }}>{rotulo}</legend>
        <p className="u-help">Regras ligadas por padrão em agentes novos deste perfil.</p>
        <div className="u-stack" style={{ gap: 'var(--up-space-2)' }}>
          {catalogoConduta.map((r) => (
            <CaixaSelecao key={r.id} rotulo={r.texto} checked={ligadas.includes(r.id)} onChange={(e) => aoMudar(catalogoConduta.map((x) => x.id).filter((id) => (id === r.id ? e.target.checked : ligadas.includes(id))))} />
          ))}
        </div>
        {erro && <p className="u-error"><span>{erro}</span></p>}
      </fieldset>
    );
  }
  switch (tipo) {
    case 'texto': {
      if (campo === 'objetivo.descricao') {
        const texto = typeof valor === 'string' ? valor : '';
        return <Campo rotulo={rotulo} erro={erro} contador={{ atual: tamanhoTexto(texto.trim()), max: LIMITE_DETALHES_OBJETIVO }}><AreaTexto rows={3} value={texto} onChange={(e) => aoMudar(e.target.value)} /></Campo>;
      }
      return <Campo rotulo={rotulo} erro={erro}><AreaTexto rows={2} value={typeof valor === 'string' ? valor : ''} onChange={(e) => aoMudar(e.target.value)} /></Campo>;
    }
    case 'lista-texto': {
      const itens = Array.isArray(valor) ? (valor as string[]) : [];
      return <Campo rotulo={rotulo} erro={erro} ajuda="Um item por linha."><AreaTexto rows={3} value={itens.join('\n')} onChange={(e) => aoMudar(e.target.value === '' ? [] : e.target.value.split('\n'))} /></Campo>;
    }
    case 'enum': {
      const nulo = campo === 'ia.esforco';
      return <Campo rotulo={rotulo} erro={erro}><Select valor={typeof valor === 'string' ? valor : ''} aoMudar={(v) => aoMudar(v === '' ? (nulo ? null : '') : v)} opcoes={campo === 'tom.preset' ? (catalogoTons ?? []).map((t) => ({ valor: t.chave, rotulo: t.rotulo })) : (ENUMS[campo] ?? [])} opcaoVazia={nulo ? 'Sem esforço definido' : undefined} placeholder="Selecione" /></Campo>;
    }
    case 'booleano':
      return <div style={{ marginBottom: 'var(--up-space-4)' }}><Alternador marcado={valor === true} aoMudar={aoMudar} rotulo={rotulo} />{erro && <p className="u-error"><span>{erro}</span></p>}</div>;
    case 'identificador':
      return <Campo rotulo={rotulo} erro={erro} ajuda="Vazio significa sem valor padrão."><Entrada value={typeof valor === 'string' ? valor : ''} onChange={(e) => aoMudar(e.target.value === '' && campo !== 'ia.modelo' ? null : e.target.value)} autoComplete="off" /></Campo>;
    case 'habilidades': {
      const ativas = Array.isArray(valor) ? (valor as string[]) : [];
      return (
        <fieldset style={{ border: 0, padding: 0, margin: '0 0 var(--up-space-4)', minWidth: 0 }}>
          <legend className="u-label" style={{ padding: 0 }}>{rotulo}</legend>
          <div className="u-stack" style={{ gap: 'var(--up-space-2)' }}>
            {habilidades.map((h) => (
              <CaixaSelecao key={h.chave} rotulo={h.nome} descricao={h.implementada && h.habilitada ? undefined : 'Indisponível no momento'} disabled={!h.implementada || !h.habilitada} checked={ativas.includes(h.chave)} onChange={(e) => aoMudar(e.target.checked ? [...ativas, h.chave] : ativas.filter((k) => k !== h.chave))} />
            ))}
          </div>
          {erro && <p className="u-error"><span>{erro}</span></p>}
        </fieldset>
      );
    }
    case 'instrucoes': {
      const v = (valor ?? { ativas: false, texto: '' }) as { ativas: boolean; texto: string };
      return (
        <div style={{ marginBottom: 'var(--up-space-4)' }}>
          <Alternador marcado={v.ativas} aoMudar={(a) => aoMudar({ ...v, ativas: a })} rotulo={`${rotulo} ligadas`} />
          <div style={{ marginTop: 'var(--up-space-3)' }}><Campo rotulo="Texto das instruções" erro={erro} contador={limite ? { atual: v.texto.length, max: limite } : undefined}><AreaTexto rows={campo === 'formatacao.instrucoes' ? 8 : 3} value={v.texto} onChange={(e) => aoMudar({ ...v, texto: e.target.value })} /></Campo></div>
        </div>
      );
    }
    case 'teto-tokens':
    case 'limite-tokens': {
      const v = (valor ?? { ativo: false, valor: tipo === 'limite-tokens' ? LIMITE_TOKENS_PADRAO : 0 }) as { ativo: boolean; valor: number };
      const faixa = tipo === 'limite-tokens' ? `De ${LIMITE_TOKENS_MIN} a ${LIMITE_TOKENS_MAX}.` : undefined;
      return (
        <div style={{ marginBottom: 'var(--up-space-4)' }}>
          <Alternador marcado={v.ativo} aoMudar={(a) => aoMudar({ ...v, ativo: a, valor: a && tipo === 'limite-tokens' && v.valor < LIMITE_TOKENS_MIN ? LIMITE_TOKENS_PADRAO : v.valor })} rotulo={`${rotulo} ligado`} />
          <div style={{ marginTop: 'var(--up-space-3)', maxWidth: '14rem' }}><Campo rotulo="Tokens" erro={erro} ajuda={faixa}><Entrada type="number" min={0} value={v.valor} onChange={(e) => aoMudar({ ...v, valor: Number(e.target.value) })} /></Campo></div>
        </div>
      );
    }
    case 'envio': {
      const v = (valor ?? { modo: 'imediato', atrasoSegundos: 0 }) as EnvioConfig;
      const s = segundosDoEnvio(v);
      return <Campo rotulo={rotulo} erro={erro} ajuda="Atraso em segundos antes do envio de cada resposta."><Select valor={String(s)} opcoes={opcoesAtraso(s)} aoMudar={(x) => aoMudar(envioDeSegundos(Number(x || 0)))} /></Campo>;
    }
    default:
      return null;
  }
}

export function AbaPadroes({ def, mudar, modelo, habilidades, erros }: { def: DefinicaoPerfil; mudar: Mudar; modelo: ModeloPerfil; habilidades: Habilidade[]; erros: Erros }) {
  const provedores = useCarregar((s) => provedoresApi.listar(s), []);
  const grupos = SECOES_PERFIL.map((s) => ({ ...s, campos: modelo.campos.filter((c) => c.campo.startsWith(`${s.chave}.`) && c.tipo !== 'bases') })).filter((g) => g.campos.length > 0);
  return (
    <div className="u-stack" style={{ maxWidth: '56rem' }}>
      <p className="u-apoio">Valores com que todo agente deste perfil começa. Precisam caber nos limites da aba Limites.</p>
      {grupos.map((g) => (
        <Cartao key={g.chave} nivel={3} titulo={g.titulo}>
          {g.campos.map((c) => (
            <CampoPadrao objetivos={def.objetivos} provedores={provedores.dados?.itens} provedorEscolhido={ler(def.padroes, 'ia.provedorId') as string | null} key={c.campo} campo={c.campo} tipo={c.tipo} valor={ler(def.padroes, c.campo)} erro={erros[`padroes.${c.campo}`]} habilidades={habilidades} catalogoConduta={modelo.catalogoConduta} catalogoTons={modelo.catalogoTons} limite={def.limites[c.campo]} aoMudar={(v) => mudar({ padroes: gravar(def.padroes, c.campo, v) })} />
          ))}
        </Cartao>
      ))}
    </div>
  );
}
