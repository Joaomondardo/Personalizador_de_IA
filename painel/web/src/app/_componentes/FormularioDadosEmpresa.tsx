'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Alerta, AreaTexto, Botao, Campo, Cartao, Entrada, useToast } from '@/componentes';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { LIMITES_DADOS, type CamposDadosEmpresa } from '../_api/empresas';
import { useSessao } from '../_sessao/ProvedorSessao';

export interface ValoresDadosEmpresa {
  nome: string;
  setor: string;
  produtos: string;
  diferenciais: string;
  publicoAlvo: string;
  horarioAtendimento: string;
}

interface Props {
  inicial: ValoresDadosEmpresa;
  /** A Upp pode renomear a empresa; a conta cliente nao (o nome aparece bloqueado fora deste componente). */
  editarNome?: boolean;
  somenteLeitura?: boolean;
  titulo?: string;
  descricao?: string;
  /** Recebe so os campos que mudaram. Deve lancar em caso de erro. */
  salvar: (campos: CamposDadosEmpresa) => Promise<void>;
  /** Conteudo extra acima dos campos (ex.: nome bloqueado). */
  topo?: React.ReactNode;
  /** Sem o cartao em volta: para uso dentro de um cartao que ja existe (etapa do formulario do agente). */
  semCartao?: boolean;
  /** Grava sozinho ~1 s depois da ultima digitacao e ao sair da tela (como o resto do editor). Sem botoes de salvar. */
  autoSalvar?: boolean;
}

const CHAVES = ['nome', 'setor', 'produtos', 'diferenciais', 'publicoAlvo', 'horarioAtendimento'] as const;

/** Formulario dos dados que ajudam o agente: estado sujo/limpo, contador, erro por campo, aviso ao sair. */
export function FormularioDadosEmpresa({ inicial, editarNome, somenteLeitura, titulo = 'Sobre a empresa', descricao, salvar, topo, semCartao, autoSalvar }: Props) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [base, setBase] = useState(inicial);
  const [v, setV] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const baseRef = useRef(base);
  const [salvoAuto, setSalvoAuto] = useState(false);

  useEffect(() => {
    if (autoSalvar) {
      // Gravacao automatica: o que a pessoa mexeu fica como esta; o que ela nao mexeu adota o valor novo do servidor
      // (ex.: outra aba gravou). Sem isso, o valor velho seria reenviado e desfaria a edicao da outra aba.
      const antiga = baseRef.current;
      setV((atual) => {
        const proximo = { ...atual };
        for (const k of CHAVES) if (atual[k].trim() === antiga[k]) proximo[k] = inicial[k];
        return proximo;
      });
      baseRef.current = inicial;
      setBase(inicial);
      return;
    }
    setBase(inicial);
    setV(inicial);
  }, [inicial, autoSalvar]);

  const sujo = useMemo(() => CHAVES.some((k) => (k === 'nome' ? editarNome : true) && v[k].trim() !== base[k]), [v, base, editarNome]);

  // Estado mais recente para a gravacao automatica (inclusive a que roda ao sair da tela).
  const vRef = useRef(v);
  vRef.current = v;
  const salvarRef = useRef(salvar);
  salvarRef.current = salvar;
  const ocupado = useRef(false);
  const tentado = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const tratarErroRef = useRef(tratarErro);
  tratarErroRef.current = tratarErro;

  useEffect(() => {
    if (!sujo) return;
    const aviso = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [sujo]);

  const campos = errosPorCampo(erro);
  const geral = erro && Object.keys(campos).length === 0 ? mensagemDeErro(erro) : null;
  const set = (k: keyof ValoresDadosEmpresa) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((x) => ({ ...x, [k]: e.target.value }));

  /** Grava o que mudou. `auto`: sem aviso de sucesso e sem mexer no que a pessoa esta digitando. */
  async function gravar(auto: boolean) {
    if (ocupado.current) return;
    const atual = vRef.current;
    const mudou: CamposDadosEmpresa = {};
    for (const k of CHAVES) {
      if (k === 'nome' && !editarNome) continue;
      if (atual[k].trim() !== baseRef.current[k]) mudou[k] = atual[k].trim();
    }
    if (Object.keys(mudou).length === 0) return;
    const marca = JSON.stringify(mudou);
    if (auto && tentado.current === marca) return; // ja recusado: espera uma nova edicao
    tentado.current = marca;
    ocupado.current = true;
    setSalvando(true);
    setSalvoAuto(false);
    setErro(null);
    try {
      await salvarRef.current(mudou);
      const salvo = { ...baseRef.current, ...mudou };
      baseRef.current = salvo;
      setBase(salvo);
      if (auto) setSalvoAuto(true);
      if (!auto) {
        setV({ ...atual, ...mudou });
        toast.sucesso('Alterações salvas.');
      }
    } catch (err) {
      if (!tratarErroRef.current(err)) setErro(err);
    } finally {
      ocupado.current = false;
      setSalvando(false);
    }
  }
  const gravarRef = useRef(gravar);
  gravarRef.current = gravar;

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    void gravar(false);
  }

  // Gravacao automatica: depois de uma pausa na digitacao, e de novo se algo mudou durante a gravacao.
  useEffect(() => {
    if (!autoSalvar || somenteLeitura || !sujo) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void gravarRef.current(true), 1000);
    return () => window.clearTimeout(timer.current);
  }, [autoSalvar, somenteLeitura, sujo, v, salvando]);

  // Ao sair da tela, o que ainda nao foi gravado vai para o servidor.
  useEffect(
    () => () => {
      if (autoSalvar && !somenteLeitura) void gravarRef.current(true);
    },
    [autoSalvar, somenteLeitura],
  );

  const botoes = somenteLeitura || autoSalvar ? null : (
    <>
              <Botao variante="secondary" disabled={!sujo || salvando} onClick={() => { setV(base); setErro(null); }}>Descartar alterações</Botao>
              <Botao type="submit" disabled={!sujo} carregando={salvando} textoCarregando="Salvando...">Salvar alterações</Botao>
    </>
  );
  const corpo = (
    <>
        {geral && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="danger">{geral}</Alerta></div>}
        {topo}
        {autoSalvar && !somenteLeitura && (
          <p className="u-help" role="status" aria-live="polite">
            {salvando ? 'Salvando...' : erro ? 'Não foi possível salvar. Corrija o campo indicado.' : sujo ? 'Alterações a salvar...' : salvoAuto ? 'Dados da empresa salvos.' : 'Estes dados são salvos sozinhos e valem para todos os agentes da empresa.'}
          </p>
        )}
        {editarNome && (
          <Campo rotulo="Nome da empresa" obrigatorio erro={campos.nome} contador={{ atual: v.nome.length, max: LIMITES_DADOS.nome }}>
            <Entrada value={v.nome} onChange={set('nome')} readOnly={somenteLeitura} autoComplete="off" />
          </Campo>
        )}
        <Campo rotulo="Setor de atuação" opcional erro={campos.setor} contador={{ atual: v.setor.length, max: LIMITES_DADOS.setor }} ajuda="Ex.: varejo de moda, clínica odontológica, escola de idiomas.">
          <Entrada value={v.setor} onChange={set('setor')} readOnly={somenteLeitura} autoComplete="off" />
        </Campo>
        <Campo rotulo="Produtos e serviços" opcional erro={campos.produtos} contador={{ atual: v.produtos.length, max: LIMITES_DADOS.produtos }} ajuda="O que a empresa vende ou presta, em poucas linhas.">
          <AreaTexto value={v.produtos} onChange={set('produtos')} readOnly={somenteLeitura} rows={4} />
        </Campo>
        <Campo rotulo="Diferenciais" opcional erro={campos.diferenciais} contador={{ atual: v.diferenciais.length, max: LIMITES_DADOS.diferenciais }} ajuda="O que faz a empresa ser escolhida em vez de outra.">
          <AreaTexto value={v.diferenciais} onChange={set('diferenciais')} readOnly={somenteLeitura} rows={4} />
        </Campo>
        <Campo rotulo="Público-alvo" opcional erro={campos.publicoAlvo} contador={{ atual: v.publicoAlvo.length, max: LIMITES_DADOS.publicoAlvo }} ajuda="Quem costuma falar com a empresa.">
          <AreaTexto value={v.publicoAlvo} onChange={set('publicoAlvo')} readOnly={somenteLeitura} rows={3} />
        </Campo>
        <Campo rotulo="Horário de atendimento da equipe" opcional erro={campos.horarioAtendimento} contador={{ atual: v.horarioAtendimento.length, max: LIMITES_DADOS.horarioAtendimento }} ajuda="Explique quando sua equipe atende pessoas. Fora desse horário o agente continua conversando, informa esse horário e não transfere para equipe nem atendente. Deixe em branco se não houver restrição.">
          <AreaTexto value={v.horarioAtendimento} onChange={set('horarioAtendimento')} readOnly={somenteLeitura} rows={4} placeholder="Ex.: Segunda a sexta, das 8h às 18h; sábado, das 8h às 12h. Fechado aos domingos e feriados nacionais. Pausa para almoço das 12h às 13h30 (horário de Brasília)." />
        </Campo>
    </>
  );

  if (semCartao) {
    return (
      <form onSubmit={enviar} noValidate>
        {corpo}
        {botoes && <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 'var(--up-space-3)', marginTop: 'var(--up-space-4)' }}>{botoes}</div>}
      </form>
    );
  }

  return (
    <form onSubmit={enviar} noValidate>
      <Cartao titulo={titulo} descricao={descricao} rodape={botoes ?? undefined}>
        {corpo}
      </Cartao>
    </form>
  );
}
