'use client';

import { useEffect, useState } from 'react';
import { Alerta, Alternador, AreaTexto, Botao, CabecalhoPagina, Campo, Cartao, Entrada, EstadoErro, Gaveta, Pagina, Selo, Tabela, textoContador, useToast } from '@/componentes';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { ROTULO_TIPO_HABILIDADE, habilidadesApi, type Habilidade } from '../../../_api/habilidades';
import { useSessao } from '../../../_sessao/ProvedorSessao';

const FASE: Record<number, string> = { 1: 'Fase 1 (disponíveis)', 2: 'Fase 2 (adiadas)' };

function GavetaHabilidade({ habilidade, aoFechar, aoSalvo }: { habilidade: Habilidade | null; aoFechar: () => void; aoSalvo: (h: Habilidade) => void }) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  useEffect(() => {
    setNome(habilidade?.nome ?? '');
    setDescricao(habilidade?.descricao ?? '');
    setErro(null);
  }, [habilidade]);
  const campos = errosPorCampo(erro);
  const geral = erro && Object.keys(campos).length === 0 ? mensagemDeErro(erro) : null;
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!habilidade) return;
    setSalvando(true);
    setErro(null);
    try {
      const r = await habilidadesApi.atualizarGlobal(habilidade.chave, { nome: nome.trim(), descricao: descricao.trim() });
      toast.sucesso('Habilidade atualizada.');
      aoSalvo(r);
    } catch (err) {
      if (!tratarErro(err)) setErro(err);
    } finally {
      setSalvando(false);
    }
  }
  return (
    <Gaveta aberto={habilidade !== null} aoFechar={aoFechar} bloqueado={salvando} titulo="Editar habilidade" descricao={habilidade ? `Chave: ${habilidade.chave}` : undefined}
      rodape={<><Botao variante="secondary" onClick={aoFechar} disabled={salvando}>Cancelar</Botao><Botao type="submit" form="form-habilidade" carregando={salvando} textoCarregando="Salvando...">Salvar</Botao></>}>
      <form id="form-habilidade" onSubmit={salvar} noValidate>
        {geral && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="danger">{geral}</Alerta></div>}
        <Campo rotulo="Nome" obrigatorio erro={campos.nome} contador={{ atual: nome.length, max: 120 }}><Entrada value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
        <Campo rotulo="Descrição" obrigatorio erro={campos.descricao} contador={{ atual: descricao.length, max: 500 }} ajuda="É o texto que o cliente lê ao escolher habilidades para o agente."><AreaTexto value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={4} /></Campo>
      </form>
    </Gaveta>
  );
}

/** Visao da conta Upp: catalogo global (GET/PATCH /skills). Vale para todas as empresas. */
export function HabilidadesGlobais() {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const { dados, setDados, carregando, recarregando, erro, recarregar } = useCarregar((s) => habilidadesApi.listarGlobais(s), []);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [editando, setEditando] = useState<Habilidade | null>(null);
  const itens = dados?.itens ?? [];

  function substituir(h: Habilidade) {
    setDados((a) => (a ? { itens: a.itens.map((x) => (x.chave === h.chave ? h : x)) } : a));
  }

  async function alternar(h: Habilidade, v: boolean) {
    setOcupado(h.chave);
    try {
      substituir(await habilidadesApi.atualizarGlobal(h.chave, { habilitada: v }));
      toast.sucesso(v ? `${h.nome} liberada para as empresas.` : `${h.nome} bloqueada para todas as empresas. Agentes já publicados não mudam.`);
    } catch (e) {
      if (!tratarErro(e)) toast.erro(mensagemDeErro(e));
    } finally {
      setOcupado(null);
    }
  }

  const fases = [1, 2].map((f) => ({ fase: f, itens: itens.filter((h) => h.fase === f).sort((a, b) => a.ordem - b.ordem) })).filter((g) => g.itens.length > 0);

  return (
    <Pagina larga>
      <CabecalhoPagina titulo="Habilidades (catálogo global)" contador={dados ? textoContador(itens.length, 'habilidade', 'habilidades', true) : undefined} descricao="O catálogo de habilidades que os agentes de todas as empresas podem receber. Cada empresa liga ou desliga as suas dentro do que você liberar aqui." aoRecarregar={recarregar} recarregando={recarregando} />
      {erro ? (
        <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar as habilidades." />
      ) : carregando ? (
        <Tabela legenda="Carregando habilidades" carregando linhas={[]} chave={(h: Habilidade) => h.chave} colunas={[{ id: 'n', cabecalho: 'Habilidade', celula: (h: Habilidade) => h.nome }, { id: 'd', cabecalho: 'Situação', celula: (h: Habilidade) => h.chave }]} />
      ) : (
        <div className="u-stack" style={{ gap: 'var(--up-space-8)' }}>
          {fases.map((g) => (
            <section key={g.fase} aria-labelledby={`fase-${g.fase}`}>
              <h2 id={`fase-${g.fase}`} className="u-secao-titulo" style={{ marginBottom: 'var(--up-space-3)' }}>{FASE[g.fase]}</h2>
              <Tabela
                legenda={FASE[g.fase]}
                linhas={g.itens}
                chave={(h) => h.chave}
                colunas={[
                  { id: 'nome', cabecalho: 'Habilidade', larguraMinima: '16rem', celula: (h) => (<div><strong style={{ fontWeight: 'var(--up-font-weight-medium)', color: 'var(--up-text-heading)' }}>{h.nome}</strong><div className="u-linha-campo__apoio">{h.descricao}</div></div>) },
                  { id: 'tipo', cabecalho: 'Tipo', celula: (h) => <Selo>{ROTULO_TIPO_HABILIDADE[h.tipo] ?? h.tipo}</Selo> },
                  { id: 'impl', cabecalho: 'Implementação', celula: (h) => (h.implementada ? <Selo status="concluido">Implementada</Selo> : <Selo status="pendente">Ainda não implementada</Selo>) },
                  {
                    id: 'hab',
                    cabecalho: 'Liberada para as empresas',
                    celula: (h) => (
                      <Alternador
                        marcado={h.habilitada}
                        aoMudar={(v) => void alternar(h, v)}
                        desabilitado={!h.implementada || ocupado === h.chave}
                        rotulo={<span className="u-sr-only">{`Liberar ${h.nome}`}</span>}
                        descricao={!h.implementada ? 'Só dá para liberar depois de implementada.' : undefined}
                      />
                    ),
                  },
                  { id: 'acoes', cabecalho: 'Ações', rotuloOculto: true, alinhamento: 'direita', celula: (h) => <Botao soIcone icone="editar" variante="ghost" tamanho="sm" aria-label={`Editar ${h.nome}`} onClick={() => setEditando(h)} /> },
                ]}
              />
            </section>
          ))}
          <Cartao nivel={3} titulo="Como funciona">
            <p className="u-apoio">Só aparecem para o cliente as habilidades implementadas e liberadas aqui. Bloquear uma habilidade a bloqueia para todas as empresas, sem alterar versões já publicadas.</p>
          </Cartao>
        </div>
      )}
      <GavetaHabilidade habilidade={editando} aoFechar={() => setEditando(null)} aoSalvo={(h) => { substituir(h); setEditando(null); }} />
    </Pagina>
  );
}
