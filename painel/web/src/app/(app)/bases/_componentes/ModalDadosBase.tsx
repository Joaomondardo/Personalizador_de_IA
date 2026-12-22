'use client';

import { useEffect, useState } from 'react';
import { Alerta, AreaTexto, Botao, Campo, CartaoRadio, Entrada, GrupoRadio, Modal, useToast } from '@/componentes';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { DESCRICAO_TIPO_BASE, ROTULO_TIPO_BASE, type DetalheBase, type TipoBase } from '../../../_api/bases';
import { useAmbienteBases } from './ambiente';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';

const TIPOS: TipoBase[] = ['MISTA', 'DOCUMENTOS', 'LINKS', 'FAQ'];

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  /** Sem `base`: cria. Com `base`: edita nome e descricao (o tipo nao muda). */
  base?: Pick<DetalheBase, 'id' | 'nome' | 'descricao'>;
  aoSalvo: (base: DetalheBase) => void;
}

export function ModalDadosBase({ aberto, aoFechar, base, aoSalvo }: Props) {
  const { tratarErro } = useSessao();
  const { api } = useAmbienteBases();
  const toast = useToast();
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [tipo, setTipo] = useState<TipoBase>('MISTA');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [erroNomeLocal, setErroNomeLocal] = useState<string | null>(null);
  /** Nome repetido já avisado: o segundo envio com o mesmo nome segue (a API aceita nomes iguais). */
  const [repetidoAvisado, setRepetidoAvisado] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setNome(base?.nome ?? '');
    setDescricao(base?.descricao ?? '');
    setTipo('MISTA');
    setErro(null);
    setErroNomeLocal(null);
    setRepetidoAvisado(null);
  }, [aberto, base]);

  const campos = errosPorCampo(erro);
  const geral = erro && Object.keys(campos).length === 0 ? mensagemDeErro(erro) : null;
  const nomeVazio = nome.trim().length === 0;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (nomeVazio) {
      setErro(null);
      setErroNomeLocal('Informe o nome da base.');
      return;
    }
    setSalvando(true);
    setErro(null);
    setErroNomeLocal(null);
    const nomeLimpo = nome.trim();
    if (repetidoAvisado !== nomeLimpo.toLocaleLowerCase('pt-BR') && (await nomeJaUsado(nomeLimpo))) {
      setRepetidoAvisado(nomeLimpo.toLocaleLowerCase('pt-BR'));
      setSalvando(false);
      return;
    }
    try {
      const r = base ? await api.atualizar(base.id, { nome: nome.trim(), descricao: descricao.trim() }) : await api.criar({ nome: nome.trim(), descricao: descricao.trim(), tipo });
      toast.sucesso(base ? 'Dados da base atualizados.' : 'Base criada. Agora adicione o conteúdo.');
      aoSalvo(r);
    } catch (err) {
      if (!tratarErro(err)) setErro(err);
    } finally {
      setSalvando(false);
    }
  }

  /** Outra base ativa com o mesmo nome (sem diferença de maiúsculas). Falha na consulta não impede salvar. */
  async function nomeJaUsado(nomeLimpo: string): Promise<boolean> {
    const alvo = nomeLimpo.toLocaleLowerCase('pt-BR');
    if (base && base.nome.trim().toLocaleLowerCase('pt-BR') === alvo) return false;
    try {
      const lista = await api.listar({ busca: nomeLimpo });
      return lista.some((b) => b.id !== base?.id && b.nome.trim().toLocaleLowerCase('pt-BR') === alvo);
    } catch {
      return false;
    }
  }

  const erroNome = campos.nome ?? erroNomeLocal ?? undefined;
  const avisoRepetido = repetidoAvisado !== null && repetidoAvisado === nome.trim().toLocaleLowerCase('pt-BR');

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      bloqueado={salvando}
      tamanho="md"
      titulo={base ? 'Editar dados da base' : 'Nova base de conhecimento'}
      descricao={base ? undefined : 'Dê um nome, diga do que ela trata e escolha o tipo de conteúdo.'}
      rodape={
        <>
          <Botao variante="secondary" onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form="form-dados-base" carregando={salvando} textoCarregando="Salvando...">{avisoRepetido ? (base ? 'Salvar mesmo assim' : 'Criar mesmo assim') : base ? 'Salvar' : 'Criar base'}</Botao>
        </>
      }
    >
      <form id="form-dados-base" onSubmit={enviar} noValidate>
        {geral && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="danger">{geral}</Alerta></div>}
        {avisoRepetido && (
          <div className="u-espaco-abaixo">
            <Alerta tom="warning" titulo="Já existe uma base com este nome">
              Duas bases com o mesmo nome ficam difíceis de distinguir na escolha do agente. Troque o nome ou continue mesmo assim.
            </Alerta>
          </div>
        )}
        <Campo rotulo="Nome" obrigatorio erro={erroNome} contador={{ atual: nome.length, max: 120 }}>
          <Entrada value={nome} onChange={(e) => { setNome(e.target.value); setErroNomeLocal(null); }} placeholder="Ex.: Catálogo de produtos" autoComplete="off" />
        </Campo>
        <Campo rotulo="Descrição" opcional erro={campos.descricao} contador={{ atual: descricao.length, max: 500 }} ajuda="Uma frase sobre o assunto da base, para você lembrar quando usá-la.">
          <AreaTexto value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} />
        </Campo>
        {!base && (
          <GrupoRadio rotulo="Tipo de conteúdo" valor={tipo} aoMudar={(v) => setTipo(v as TipoBase)}>
            {TIPOS.map((t) => (
              <CartaoRadio key={t} valor={t} rotulo={ROTULO_TIPO_BASE[t]} descricao={DESCRICAO_TIPO_BASE[t]} />
            ))}
          </GrupoRadio>
        )}
      </form>
    </Modal>
  );
}
