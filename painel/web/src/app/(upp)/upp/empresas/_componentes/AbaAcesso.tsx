'use client';

import { useEffect, useState } from 'react';
import { Alerta, Alternador, Botao, Campo, Cartao, Entrada, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { empresasApi, type EmpresaUpp } from '../../../../_api/empresas';
import { useSessao } from '../../../../_sessao/ProvedorSessao';

export function AbaAcesso({ empresa, aoAtualizar, somenteLeitura = false }: { empresa: EmpresaUpp; aoAtualizar: (e: EmpresaUpp) => void; somenteLeitura?: boolean }) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [limite, setLimite] = useState(String(empresa.limiteAgentes));
  const [salvandoLimite, setSalvandoLimite] = useState(false);
  const [salvandoAcesso, setSalvandoAcesso] = useState(false);
  const [erroLimite, setErroLimite] = useState<string | undefined>();
  const [erroAcesso, setErroAcesso] = useState<string | null>(null);

  useEffect(() => setLimite(String(empresa.limiteAgentes)), [empresa.limiteAgentes]);

  async function alterarAcesso(v: boolean) {
    setSalvandoAcesso(true);
    setErroAcesso(null);
    try {
      aoAtualizar(await empresasApi.alterarAcesso(empresa.id, v));
      toast.sucesso(v ? 'Acesso liberado. As pessoas desta empresa já podem entrar.' : 'Acesso desligado. Ninguém desta empresa entra até você liberar de novo.');
    } catch (e) {
      if (!tratarErro(e)) setErroAcesso(e instanceof ErroApi && e.codigo === 'MASTER_NAO_DESABILITAVEL' ? 'A empresa master não pode ter o acesso desligado.' : mensagemDeErro(e));
    } finally {
      setSalvandoAcesso(false);
    }
  }

  async function salvarLimite(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(limite);
    // Vazio, letras e decimais nao valem (Number('') daria 0 e gravaria "sem agentes" com mensagem de sucesso).
    if (!/^\d+$/.test(limite.trim()) || n > 10000) {
      setErroLimite('Use um número inteiro de 0 a 10.000.');
      return;
    }
    setErroLimite(undefined);
    setSalvandoLimite(true);
    try {
      aoAtualizar(await empresasApi.alterarLimite(empresa.id, n));
      toast.sucesso('Limite de agentes atualizado.');
    } catch (err) {
      if (!tratarErro(err)) setErroLimite(errosPorCampo(err).limiteAgentes ?? mensagemDeErro(err));
    } finally {
      setSalvandoLimite(false);
    }
  }

  const limiteSujo = Number(limite) !== empresa.limiteAgentes || limite.trim() === '';
  return (
    <div className="u-stack" style={{ maxWidth: '48rem' }}>
      <Cartao titulo="Acesso da empresa" descricao="Quando desligado, ninguém desta empresa consegue entrar no painel.">
        {erroAcesso && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="danger" aoFechar={() => setErroAcesso(null)}>{erroAcesso}</Alerta></div>}
        <Alternador
          marcado={empresa.acessoHabilitado}
          aoMudar={alterarAcesso}
          desabilitado={salvandoAcesso || empresa.master || somenteLeitura}
          rotulo="Acesso liberado"
          descricao={empresa.master ? 'A empresa master não pode ser desligada.' : 'Desligar não apaga nada: os agentes e as bases continuam guardados.'}
        />
      </Cartao>
      <form onSubmit={salvarLimite} noValidate>
        <Cartao
          titulo="Limite de agentes"
          descricao="Quantos agentes esta empresa pode ter ao mesmo tempo."
          rodape={somenteLeitura ? undefined : <Botao type="submit" disabled={!limiteSujo} carregando={salvandoLimite} textoCarregando="Salvando...">Salvar limite</Botao>}
        >
          <div style={{ maxWidth: '16rem' }}>
            <Campo rotulo="Limite de agentes" erro={erroLimite} ajuda="Reduzir abaixo da quantidade atual não apaga agentes, só impede criar novos.">
              <Entrada type="number" min={0} max={10000} readOnly={somenteLeitura} value={limite} onChange={(e) => setLimite(e.target.value)} />
            </Campo>
          </div>
        </Cartao>
      </form>
    </div>
  );
}
