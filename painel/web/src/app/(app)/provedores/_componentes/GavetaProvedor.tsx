'use client';

import { useEffect, useState } from 'react';
import { Alerta, Alternador, Botao, CaixaSelecao, Campo, Entrada, Gaveta, Select, useToast } from '@/componentes';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { FAIXAS, ROTULO_FAIXA, type FaixaId, type TabelaFaixas } from '../../../_api/faixas';
import { MODELOS_OPENAI } from '../../../_api/modelos-openai';
import { provedoresApi, ROTULO_CUSTO_MODELO, ROTULO_ESFORCO, type CustoModelo, type Esforco, type ModeloEntrada, type ProvedorAdmin } from '../../../_api/provedores';
import { SUGESTOES_DE_MODELO } from '../../../_api/sugestoes-modelo';
import { useSessao } from '../../../_sessao/ProvedorSessao';

const TIPOS = [{ valor: 'openai', rotulo: 'ChatGPT (OpenAI)' }];
const URL_CHAVE_OPENAI = 'https://platform.openai.com/api-keys';

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  /** Sem `provedor`: cria. */
  provedor: ProvedorAdmin | null;
  aoSalvo: (p: ProvedorAdmin) => void;
}

export function GavetaProvedor({ aberto, aoFechar, provedor, aoSalvo }: Props) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [nome, setNome] = useState('');
  const [credencial, setCredencial] = useState('');
  const [urlPrecos, setUrlPrecos] = useState('');
  const [ativo, setAtivo] = useState(true);
  const [modelos, setModelos] = useState<ModeloEntrada[]>([]);
  const [faixas, setFaixas] = useState<TabelaFaixas | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [local, setLocal] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!aberto) return;
    setNome(provedor?.nome ?? '');
    setCredencial('');
    setUrlPrecos(provedor?.urlPrecos ?? '');
    setAtivo(provedor?.ativo ?? true);
    setModelos(provedor ? provedor.modelos.map((m) => ({ id: m.id, nome: m.nome, esforcos: [...m.esforcos], oferecer: m.oferecer === true, bomPara: m.bomPara ?? '', custo: m.custo ?? null })) : []);
    setFaixas(provedor?.faixas ?? null);
    setErro(null);
    setLocal({});
  }, [aberto, provedor]);

  const campos = { ...errosPorCampo(erro), ...local };
  const geral = erro && Object.keys(errosPorCampo(erro)).length === 0 ? mensagemDeErro(erro) : null;
  const marcados = new Set(modelos.map((m) => m.id));
  // Modelos ja gravados que nao estao na lista (cadastro antigo): continuam aparecendo para nao sumirem ao salvar.
  const foraDaLista = modelos.filter((m) => !MODELOS_OPENAI.some((c) => c.id === m.id));
  const alternar = (m: ModeloEntrada, marcar: boolean) =>
    setModelos((l) => (marcar ? [...l.filter((x) => x.id !== m.id), { id: m.id, nome: m.nome, esforcos: [...m.esforcos], oferecer: false, bomPara: '', custo: null }] : l.filter((x) => x.id !== m.id)));

  /** Liga a escolha por faixas com uma tabela inicial (primeiro modelo marcado em todas); a Upp acerta cada faixa depois. */
  const ligarFaixas = () => {
    const m = modelos[0];
    if (!m) return;
    const inicial = { modelo: m.id, esforco: m.esforcos[0] ?? null };
    setFaixas({ economica: { ...inicial }, equilibrada: { ...inicial }, avancada: { ...inicial } });
  };
  const ajustarFaixa = (faixa: FaixaId, parte: Partial<TabelaFaixas[FaixaId]>) => setFaixas((t) => (t ? { ...t, [faixa]: { ...t[faixa], ...parte } } : t));
  const trocarModeloDaFaixa = (faixa: FaixaId, id: string) => {
    const m = modelos.find((x) => x.id === id);
    ajustarFaixa(faixa, { modelo: id, esforco: m ? (m.esforcos.includes(faixas?.[faixa].esforco as Esforco) ? faixas?.[faixa].esforco ?? null : m.esforcos[0] ?? null) : null });
  };

  const ajustar = (id: string, parte: Partial<ModeloEntrada>) => setModelos((l) => l.map((x) => (x.id === id ? { ...x, ...parte } : x)));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (!nome.trim()) l.nome = 'Informe o nome do provedor.';
    if (!provedor && credencial.trim().length < 8) l.credencial = 'Informe a chave de API (pelo menos 8 caracteres).';
    if (provedor && credencial && credencial.trim().length < 8) l.credencial = 'Use pelo menos 8 caracteres.';
    if (modelos.length === 0) l.modelos = 'Marque pelo menos um modelo.';
    if (faixas) {
      for (const f of FAIXAS) {
        const m = modelos.find((x) => x.id === faixas[f].modelo);
        if (!m) l[`faixas.${f}`] = 'Escolha um dos modelos marcados acima.';
        else if (m.esforcos.length > 0 && !(m.esforcos as string[]).includes(faixas[f].esforco ?? '')) l[`faixas.${f}`] = 'Escolha o nível de raciocínio.';
      }
    }
    setLocal(l);
    if (Object.keys(l).length) return;
    setSalvando(true);
    setErro(null);
    const ms = modelos.map((m) => ({ id: m.id, nome: m.nome, esforcos: m.esforcos, oferecer: m.oferecer === true, bomPara: (m.bomPara ?? '').trim(), custo: m.custo ?? null }));
    try {
      const r = provedor
        ? await provedoresApi.atualizar(provedor.id, { nome: nome.trim(), ativo, modelos: ms, faixas, urlPrecos: urlPrecos.trim(), ...(credencial ? { credencial: credencial.trim() } : {}) })
        : await provedoresApi.criar({ nome: nome.trim(), tipo: 'openai', credencial: credencial.trim(), modelos: ms, ...(faixas ? { faixas } : {}), urlPrecos: urlPrecos.trim() });
      toast.sucesso(provedor ? 'Provedor atualizado.' : 'Provedor criado.');
      aoSalvo(r);
    } catch (err) {
      if (!tratarErro(err)) setErro(err);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Gaveta
      aberto={aberto}
      aoFechar={aoFechar}
      bloqueado={salvando}
      titulo={provedor ? 'Editar provedor' : 'Adicionar provedor'}
      descricao={provedor ? undefined : 'Configure um provedor de IA para os agentes usarem.'}
      rodape={<><Botao variante="secondary" onClick={aoFechar} disabled={salvando}>Cancelar</Botao><Botao type="submit" form="form-provedor" carregando={salvando} textoCarregando="Salvando...">Salvar</Botao></>}
    >
      <form id="form-provedor" onSubmit={salvar} noValidate>
        {geral && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="danger">{geral}</Alerta></div>}
        <Campo rotulo="Provedor" obrigatorio ajuda="Por enquanto só o ChatGPT (OpenAI) está disponível.">
          <Select valor="openai" opcoes={TIPOS} desabilitado aoMudar={() => undefined} />
        </Campo>
        <Campo
          rotulo={provedor ? 'Trocar chave da API' : 'Chave da API'}
          obrigatorio={!provedor}
          erro={campos.credencial}
          ajuda={provedor ? `Deixe em branco para manter a atual${provedor.credencialFinal ? ` (termina em ${provedor.credencialFinal})` : ''}. A chave nunca aparece na tela.` : 'Sua chave é guardada cifrada e nunca aparece de novo na tela.'}
        >
          <Entrada type="password" revelavel value={credencial} onChange={(e) => setCredencial(e.target.value)} autoComplete="new-password" placeholder="Chave" />
        </Campo>
        <Campo rotulo="Nome" obrigatorio erro={campos.nome} contador={{ atual: nome.length, max: 120 }} ajuda="Como este provedor aparece na escolha dos agentes.">
          <Entrada value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" placeholder="Nome" />
        </Campo>
        {provedor && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alternador marcado={ativo} aoMudar={setAtivo} rotulo="Provedor ativo" descricao="Desativado, ele deixa de aparecer para os clientes." /></div>}

        <fieldset style={{ border: 0, padding: 0, margin: '0 0 var(--up-space-4)', minWidth: 0 }}>
          <legend className="u-label">Modelos disponíveis</legend>
          <p className="u-help" style={{ marginTop: 0 }}>Marque os modelos que os agentes poderão usar com esta chave.</p>
          {campos.modelos && <p className="u-error" role="alert"><span>{campos.modelos}</span></p>}
          <div className="u-stack" style={{ gap: 'var(--up-space-2)' }}>
            {MODELOS_OPENAI.map((m) => (
              <CaixaSelecao key={m.id} rotulo={m.nome} descricao={m.descricao} checked={marcados.has(m.id)} onChange={(e) => alternar(m, e.target.checked)} />
            ))}
            {foraDaLista.map((m) => (
              <CaixaSelecao key={m.id} rotulo={m.nome} descricao={`${m.id} · cadastrado antes, fora da lista`} checked onChange={(e) => alternar(m, e.target.checked)} />
            ))}
          </div>
        </fieldset>

        {modelos.length > 0 && (
          <fieldset style={{ border: 0, padding: 0, margin: '0 0 var(--up-space-4)', minWidth: 0 }}>
            <legend className="u-label">Modelos que o cliente vê</legend>
            <p className="u-help" style={{ marginTop: 0 }}>
              O cliente escolhe o modelo do agente entre cartões. Marque os que aparecem, escreva uma linha &quot;bom para&quot; e escolha a faixa de custo. Sem nenhum marcado, ele só vê o modelo que o agente já usa e o recomendado no perfil.
            </p>
            <div className="u-stack" style={{ gap: 'var(--up-space-4)' }}>
              {modelos.map((m) => {
                const sugestao = SUGESTOES_DE_MODELO[m.id];
                return (
                  <div key={m.id} className="u-stack" style={{ gap: 'var(--up-space-2)' }}>
                    <CaixaSelecao rotulo={`Oferecer ${m.nome}`} checked={m.oferecer === true} onChange={(e) => ajustar(m.id, { oferecer: e.target.checked })} />
                    {m.oferecer === true && (
                      <>
                        <Campo rotulo={`Bom para (${m.nome})`} contador={{ atual: (m.bomPara ?? '').length, max: 160 }}>
                          <Entrada value={m.bomPara ?? ''} onChange={(e) => ajustar(m.id, { bomPara: e.target.value.slice(0, 160) })} autoComplete="off" />
                        </Campo>
                        <Campo rotulo={`Faixa de custo (${m.nome})`}>
                          <Select
                            valor={m.custo ?? ''}
                            placeholder="Sem faixa"
                            opcoes={(['baixo', 'medio', 'alto'] as CustoModelo[]).map((c) => ({ valor: c, rotulo: ROTULO_CUSTO_MODELO[c] }))}
                            aoMudar={(v) => ajustar(m.id, { custo: (v || null) as CustoModelo | null })}
                          />
                        </Campo>
                        {sugestao && (
                          <div>
                            <Botao variante="ghost" tamanho="sm" onClick={() => ajustar(m.id, { bomPara: sugestao.bomPara, custo: sugestao.custo })}>
                              Usar a sugestão da régua
                            </Botao>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
        )}

        {modelos.length > 0 && (
          <fieldset style={{ border: 0, padding: 0, margin: '0 0 var(--up-space-4)', minWidth: 0 }}>
            {/* Texto aprovado pelo João em 21/12: toda a seção "Faixas do Modelo de IA". */}
            <legend className="u-label">Faixas do Modelo de IA</legend>
            <p className="u-help" style={{ marginTop: 0 }}>
              O cliente escolhe entre Econômica, Equilibrada e Avançada, sem ver o nome do modelo nem o nível de raciocínio. Aqui você diz para onde cada faixa aponta.
              A mudança vale para as próximas escolhas; o que já está publicado não muda.
            </p>
            <Alternador marcado={faixas !== null} aoMudar={(v) => (v ? ligarFaixas() : setFaixas(null))} rotulo="Escolha por faixas" descricao="Desligado, o cliente escolhe entre os modelos oferecidos acima." />
            {faixas && (
              <div className="u-stack" style={{ gap: 'var(--up-space-3)', marginTop: 'var(--up-space-3)' }}>
                {FAIXAS.map((f) => {
                  const m = modelos.find((x) => x.id === faixas[f].modelo);
                  return (
                    <div key={f} className="u-stack" style={{ gap: 'var(--up-space-2)' }}>
                      <Campo rotulo={`Modelo da faixa ${ROTULO_FAIXA[f]}`} erro={campos[`faixas.${f}`]}>
                        <Select
                          valor={faixas[f].modelo}
                          placeholder="Escolha o modelo"
                          opcoes={modelos.map((x) => ({ valor: x.id, rotulo: x.nome }))}
                          aoMudar={(v) => v && trocarModeloDaFaixa(f, v)}
                        />
                      </Campo>
                      {m && m.esforcos.length > 0 && (
                        <Campo rotulo={`Raciocínio da faixa ${ROTULO_FAIXA[f]}`}>
                          <Select
                            valor={faixas[f].esforco ?? ''}
                            placeholder="Escolha o nível"
                            opcoes={m.esforcos.map((e) => ({ valor: e, rotulo: ROTULO_ESFORCO[e] }))}
                            aoMudar={(v) => ajustarFaixa(f, { esforco: v || null })}
                          />
                        </Campo>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {provedor && JSON.stringify(faixas) !== JSON.stringify(provedor.faixas ?? null) && (
              <div style={{ marginTop: 'var(--up-space-3)' }}>
                <Alerta tom="info">Agentes que já existem continuam com o modelo atual.</Alerta>
              </div>
            )}
          </fieldset>
        )}

        <Alerta tom="info">
          <a className="u-link" href={URL_CHAVE_OPENAI} target="_blank" rel="noopener noreferrer">Obtenha sua chave de API da OpenAI</a>
          <br />
          É recomendável cadastrar um cartão de crédito na conta da OpenAI e usar o plano pago antes de gerar a chave. Isso evita erros de limite de uso (erro 429).
        </Alerta>
      </form>
    </Gaveta>
  );
}
