'use client';

import { useEffect, useState } from 'react';
import { Alerta, Alternador, Botao, CaixaSelecao, Campo, Entrada, Gaveta, Select, useToast } from '@/componentes';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { MODELOS_OPENAI } from '../../../_api/modelos-openai';
import { provedoresApi, type EscopoProvedor, type ModeloEntrada, type ProvedorAdmin } from '../../../_api/provedores';
import { useSessao } from '../../../_sessao/ProvedorSessao';

const TIPOS = [{ valor: 'openai', rotulo: 'ChatGPT (OpenAI)' }];
const URL_CHAVE_OPENAI = 'https://platform.openai.com/api-keys';

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  escopo: EscopoProvedor;
  /** Sem `provedor`: cria. */
  provedor: ProvedorAdmin | null;
  aoSalvo: (p: ProvedorAdmin) => void;
}

export function GavetaProvedor({ aberto, aoFechar, escopo, provedor, aoSalvo }: Props) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [nome, setNome] = useState('');
  const [credencial, setCredencial] = useState('');
  const [urlPrecos, setUrlPrecos] = useState('');
  const [ativo, setAtivo] = useState(true);
  const [modelos, setModelos] = useState<ModeloEntrada[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [local, setLocal] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!aberto) return;
    setNome(provedor?.nome ?? '');
    setCredencial('');
    setUrlPrecos(provedor?.urlPrecos ?? '');
    setAtivo(provedor?.ativo ?? true);
    setModelos(provedor ? provedor.modelos.map((m) => ({ id: m.id, nome: m.nome, esforcos: [...m.esforcos] })) : []);
    setErro(null);
    setLocal({});
  }, [aberto, provedor]);

  const campos = { ...errosPorCampo(erro), ...local };
  const geral = erro && Object.keys(errosPorCampo(erro)).length === 0 ? mensagemDeErro(erro) : null;
  const marcados = new Set(modelos.map((m) => m.id));
  // Modelos ja gravados que nao estao na lista (cadastro antigo): continuam aparecendo para nao sumirem ao salvar.
  const foraDaLista = modelos.filter((m) => !MODELOS_OPENAI.some((c) => c.id === m.id));
  const alternar = (m: ModeloEntrada, marcar: boolean) =>
    setModelos((l) => (marcar ? [...l.filter((x) => x.id !== m.id), { id: m.id, nome: m.nome, esforcos: [...m.esforcos] }] : l.filter((x) => x.id !== m.id)));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (!nome.trim()) l.nome = 'Informe o nome do provedor.';
    if (!provedor && credencial.trim().length < 8) l.credencial = 'Informe a chave de API (pelo menos 8 caracteres).';
    if (provedor && credencial && credencial.trim().length < 8) l.credencial = 'Use pelo menos 8 caracteres.';
    if (modelos.length === 0) l.modelos = 'Marque pelo menos um modelo.';
    setLocal(l);
    if (Object.keys(l).length) return;
    setSalvando(true);
    setErro(null);
    const ms = modelos.map((m) => ({ id: m.id, nome: m.nome, esforcos: m.esforcos }));
    try {
      const r = provedor
        ? await provedoresApi.atualizar(escopo, provedor.id, { nome: nome.trim(), ativo, modelos: ms, urlPrecos: urlPrecos.trim(), ...(credencial ? { credencial: credencial.trim() } : {}) })
        : await provedoresApi.criar(escopo, { nome: nome.trim(), tipo: 'openai', credencial: credencial.trim(), modelos: ms, urlPrecos: urlPrecos.trim() });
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
        {escopo === 'empresa' && !provedor && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="info">Este provedor é só da sua empresa e o uso dele é cobrado na sua chave. Outras empresas não o veem.</Alerta></div>}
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
        {provedor && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alternador marcado={ativo} aoMudar={setAtivo} rotulo="Provedor ativo" descricao={escopo === 'empresa' ? 'Desativado, ele deixa de aparecer na escolha dos agentes.' : 'Desativado, ele deixa de aparecer para os clientes.'} /></div>}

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

        <Alerta tom="info">
          <a className="u-link" href={URL_CHAVE_OPENAI} target="_blank" rel="noopener noreferrer">Obtenha sua chave de API da OpenAI</a>
          <br />
          É recomendável cadastrar um cartão de crédito na conta da OpenAI e usar o plano pago antes de gerar a chave. Isso evita erros de limite de uso (erro 429).
        </Alerta>
      </form>
    </Gaveta>
  );
}
