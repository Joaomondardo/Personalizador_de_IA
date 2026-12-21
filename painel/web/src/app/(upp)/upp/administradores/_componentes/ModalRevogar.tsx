'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { Alerta, Botao, Campo, Modal } from '@/componentes';
import { administradoresUppApi, MOTIVO_MAX, MOTIVO_MIN, TEM_CONTROLE, type AdministradorUpp } from '../../../../_api/administradores-upp';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { AreaMotivo, AvisoMotivo } from './AvisoMotivo';
import { falhaDeEscrita, focarFalha, type FalhaDeEscrita } from './erros';

interface Props {
  alvo: AdministradorUpp;
  /** Revogar o proprio acesso: a sessao termina na hora. */
  ehVoce: boolean;
  aoFechar: () => void;
  /** Revogacao gravada (204). */
  aoRevogar: () => void;
  aoListaDesatualizada: () => void;
}

/** Confirmacao com motivo para revogar o acesso de uma pessoa (administrador ou equipe). Monte so quando abrir. */
export function ModalRevogar({ alvo, ehVoce, aoFechar, aoRevogar, aoListaDesatualizada }: Props) {
  const { tratarErro } = useSessao();
  const idForm = useId();
  const idAviso = `${idForm}-aviso`;
  const formulario = useRef<HTMLFormElement>(null);
  const [motivo, setMotivo] = useState('');
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState<FalhaDeEscrita | null>(null);

  const mot = motivo.trim();
  const erroMotivo =
    mot.length < MOTIVO_MIN || mot.length > MOTIVO_MAX
      ? `Explique em ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres.`
      : TEM_CONTROLE.test(mot)
        ? 'Não use caracteres de controle.'
        : null;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setTentou(true);
    if (erroMotivo) {
      focarFalha(formulario.current);
      return;
    }
    if (enviando) return;
    setEnviando(true);
    setFalha(null);
    try {
      await administradoresUppApi.revogar(alvo.papel, { pessoaId: alvo.pessoaId, motivo: mot });
      aoRevogar();
    } catch (err) {
      if (tratarErro(err)) {
        aoFechar();
        return;
      }
      const f = falhaDeEscrita(err);
      if (f.recarregar) aoListaDesatualizada();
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
      titulo={ehVoce ? 'Revogar o seu próprio acesso?' : `Revogar o acesso de ${alvo.pessoaRotulo} (${alvo.pessoaId})?`}
      descricao={
        (ehVoce
          ? 'Você perde o acesso de administrador e esta sessão termina. Para voltar, outro administrador precisa conceder o acesso de novo.'
          : `A pessoa perde o acesso de ${alvo.papel === 'UPP' ? 'equipe' : 'administrador'} e a sessão dela termina em instantes. Para voltar, um administrador precisa conceder o acesso de novo.`) + ` Identificador: ${alvo.pessoaId}.`
      }
      tamanho="md"
      rodape={
        <>
          <Botao type="button" variante="secondary" onClick={aoFechar} disabled={enviando} data-foco-inicial>
            Cancelar
          </Botao>
          <Botao type="submit" form={idForm} variante="destructive" carregando={enviando} textoCarregando="Revogando">
            Revogar acesso
          </Botao>
        </>
      }
    >
      <form ref={formulario} id={idForm} onSubmit={enviar} noValidate>
        <div className="u-stack">
          {falha?.geral && (
            <div tabIndex={-1} data-falha>
              <Alerta tom="danger" titulo="Não foi possível revogar">
                {falha.geral}
              </Alerta>
            </div>
          )}
          <AvisoMotivo id={idAviso} />
          <Campo rotulo="Motivo da revogação" obrigatorio erro={(tentou && erroMotivo) || falha?.campos.motivo} contador={{ atual: mot.length, max: MOTIVO_MAX }}>
            <AreaMotivo avisoId={idAviso} rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} disabled={enviando} />
          </Campo>
        </div>
      </form>
    </Modal>
  );
}
