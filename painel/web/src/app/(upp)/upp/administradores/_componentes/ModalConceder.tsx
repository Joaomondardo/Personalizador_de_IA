'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { Alerta, Botao, Campo, CartaoRadio, Entrada, GrupoRadio, Icone, Modal } from '@/componentes';
import {
  administradoresUppApi,
  MOTIVO_MAX,
  MOTIVO_MIN,
  PADRAO_PESSOA_ID,
  ROTULO_MAX,
  ROTULO_MIN,
  TEM_CONTROLE,
  ROTULO_ACESSO_UPP,
  type AcessoUpp,
  type AdministradorConcedido,
} from '../../../../_api/administradores-upp';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { AreaMotivo, AvisoMotivo } from './AvisoMotivo';
import { falhaDeEscrita, focarFalha, type FalhaDeEscrita } from './erros';

interface Props {
  aoFechar: () => void;
  /** Concessao gravada (201). */
  aoConceder: (item: AdministradorConcedido) => void;
  /** Um 409 de estado mostra que a lista esta velha. */
  aoListaDesatualizada: () => void;
}

/** O que cada acesso permite. Quem recusa de verdade e a API; aqui e so para quem concede escolher certo. */
const OPCOES: Array<{ acesso: AcessoUpp; descricao: string }> = [
  { acesso: 'UPP', descricao: 'Trabalha nas empresas clientes: agentes, bases e dados da empresa. Não mexe em chaves de IA, webhooks, perfis, liberação de empresas nem nos acessos da Upp.' },
  { acesso: 'MASTER', descricao: 'Vê e altera tudo na área da Upp, inclusive conceder e revogar acessos.' },
];

/** Conceder o acesso de administrador ou de equipe. Monte so quando abrir (campos limpos a cada abertura). O identificador vem de quem vai receber o acesso: confira quem e antes de enviar. */
export function ModalConceder({ aoFechar, aoConceder, aoListaDesatualizada }: Props) {
  const { tratarErro } = useSessao();
  const idForm = useId();
  const idAviso = `${idForm}-aviso`;
  const formulario = useRef<HTMLFormElement>(null);
  const [pessoaId, setPessoaId] = useState('');
  const [rotulo, setRotulo] = useState('');
  const [acesso, setAcesso] = useState<AcessoUpp | null>(null); // nada vem marcado: dar o acesso maior sem querer e o erro mais caro
  const [motivo, setMotivo] = useState('');
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState<FalhaDeEscrita | null>(null);

  const id = pessoaId.trim();
  const nome = rotulo.trim();
  const mot = motivo.trim();
  const erroId = !PADRAO_PESSOA_ID.test(id) ? 'Cole o identificador que a pessoa enviou: de 1 a 64 caracteres, sem espaço, sem acento e sem a barra vertical "|".' : null;
  const erroNome =
    nome.length < ROTULO_MIN || nome.length > ROTULO_MAX
      ? `Use de ${ROTULO_MIN} a ${ROTULO_MAX} caracteres.`
      : TEM_CONTROLE.test(nome)
        ? 'Não use caracteres de controle.'
        : null;
  const erroMotivo =
    mot.length < MOTIVO_MIN || mot.length > MOTIVO_MAX
      ? `Explique em ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres.`
      : TEM_CONTROLE.test(mot)
        ? 'Não use caracteres de controle.'
        : null;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setTentou(true);
    if (erroId || erroNome || !acesso || erroMotivo) {
      focarFalha(formulario.current);
      return;
    }
    if (enviando) return;
    setEnviando(true);
    setFalha(null);
    try {
      const item = await administradoresUppApi.conceder(acesso, { pessoaId: id, pessoaRotulo: nome, motivo: mot });
      aoConceder(item);
    } catch (err) {
      if (tratarErro(err)) {
        aoFechar();
        return;
      }
      const f = falhaDeEscrita(err);
      if (f.recarregar) aoListaDesatualizada();
      // 409, 403, 429 e 503: o formulario continua preenchido, com a mensagem no topo.
      setFalha(f);
      focarFalha(formulario.current);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      bloqueado={enviando}
      titulo="Conceder acesso"
      descricao="A pessoa passa a entrar na área da Upp com o acesso que você escolher."
      tamanho="md"
      rodape={
        <>
          <Botao type="button" variante="secondary" onClick={aoFechar} disabled={enviando}>
            Cancelar
          </Botao>
          <Botao type="submit" form={idForm} carregando={enviando} textoCarregando="Concedendo">
            Conceder acesso
          </Botao>
        </>
      }
    >
      <form ref={formulario} id={idForm} onSubmit={enviar} noValidate>
        <div className="u-stack">
          {falha?.geral && (
            <div tabIndex={-1} data-falha>
              <Alerta tom="danger" titulo="Não foi possível conceder">
                {falha.geral}
              </Alerta>
            </div>
          )}
          <Campo rotulo="Identificador da pessoa" obrigatorio ajuda="A própria pessoa vê este código na tela de sem acesso e o envia a você. Confira com ela antes de conceder." erro={(tentou && erroId) || falha?.campos.pessoaId}>
            <Entrada value={pessoaId} onChange={(e) => setPessoaId(e.target.value)} autoComplete="off" spellCheck={false} disabled={enviando} maxLength={80} />
          </Campo>
          <Campo rotulo="Nome da pessoa" obrigatorio ajuda="Como ela aparece nos registros. Não pode começar com “operador:” nem “quebra de vidro:”." erro={(tentou && erroNome) || falha?.campos.pessoaRotulo} contador={{ atual: nome.length, max: ROTULO_MAX }}>
            <Entrada value={rotulo} onChange={(e) => setRotulo(e.target.value)} autoComplete="off" disabled={enviando} />
          </Campo>
          <div data-invalido={(tentou && !acesso) || undefined}>
            <GrupoRadio
              rotulo={
                <>
                  Acesso
                  <span className="u-label__req" aria-hidden="true">
                    *
                  </span>
                </>
              }
              valor={acesso}
              aoMudar={(v) => setAcesso(v as AcessoUpp)}
              desabilitado={enviando}
            >
              {OPCOES.map((o) => (
                <CartaoRadio key={o.acesso} valor={o.acesso} rotulo={ROTULO_ACESSO_UPP[o.acesso]} descricao={o.descricao} />
              ))}
              {tentou && !acesso && (
                <p className="u-error" role="alert">
                  <Icone nome="erro" tamanho={16} />
                  <span>Escolha o acesso que a pessoa vai ter.</span>
                </p>
              )}
            </GrupoRadio>
          </div>
          <AvisoMotivo id={idAviso} />
          <Campo rotulo="Motivo da concessão" obrigatorio erro={(tentou && erroMotivo) || falha?.campos.motivo} contador={{ atual: mot.length, max: MOTIVO_MAX }}>
            <AreaMotivo avisoId={idAviso} rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} disabled={enviando} />
          </Campo>
        </div>
      </form>
    </Modal>
  );
}
