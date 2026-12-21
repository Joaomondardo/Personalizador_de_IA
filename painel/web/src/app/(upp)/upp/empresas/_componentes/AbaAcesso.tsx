'use client';

import { type FormEvent, useState } from 'react';
import { Alerta, Alternador, Botao, Campo, Cartao, Entrada, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { empresasApi, type EmpresaUpp } from '../../../../_api/empresas';
import { useSessao } from '../../../../_sessao/ProvedorSessao';

/** Sem limite de agentes desde 18/12 (rodada 6): a Upp so libera ou desliga o acesso. */
export function AbaAcesso({ empresa, aoAtualizar, somenteLeitura = false }: { empresa: EmpresaUpp; aoAtualizar: (e: EmpresaUpp) => void; somenteLeitura?: boolean }) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [salvandoAcesso, setSalvandoAcesso] = useState(false);
  const [erroAcesso, setErroAcesso] = useState<string | null>(null);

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
      {/* A conta Upp nao tem bases: nao ha o que limitar. */}
      {!empresa.master && <LimiteDeLeitura empresa={empresa} aoAtualizar={aoAtualizar} somenteLeitura={somenteLeitura} />}
    </div>
  );
}

const LIMITE_MAXIMO = 10_000;

/** Limite diario da leitura de imagem e PDF escaneado por IA. PROPOSTA: textos desta parte (21/12/2026). */
function LimiteDeLeitura({ empresa, aoAtualizar, somenteLeitura }: { empresa: EmpresaUpp; aoAtualizar: (e: EmpresaUpp) => void; somenteLeitura: boolean }) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [valor, setValor] = useState(String(empresa.limitePaginasVisao));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const limite = Number(valor);
    if (!/^\d+$/.test(valor.trim()) || limite > LIMITE_MAXIMO) {
      setErro('Informe um número inteiro de 0 a 10.000.');
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const atualizada = await empresasApi.alterarLimiteVisao(empresa.id, limite);
      aoAtualizar(atualizada);
      setValor(String(atualizada.limitePaginasVisao));
      toast.sucesso(limite === 0 ? 'Leitura de imagens desligada para esta empresa.' : 'Limite de leitura de imagens salvo.');
    } catch (falha) {
      if (!tratarErro(falha)) setErro(mensagemDeErro(falha));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Cartao titulo="Leitura de imagens" descricao="Quantas páginas de imagem e de PDF escaneado a IA pode ler por dia para esta empresa. Cada imagem conta como uma página.">
      <form className="u-stack" onSubmit={salvar} noValidate>
        <div style={{ maxWidth: '14rem' }}>
          <Campo rotulo="Páginas por dia" erro={erro ?? undefined} ajuda="Zero desliga a leitura.">
            <Entrada type="number" min={0} max={LIMITE_MAXIMO} step={1} inputMode="numeric" value={valor} disabled={somenteLeitura || salvando} onChange={(e) => setValor(e.target.value)} />
          </Campo>
        </div>
        {!somenteLeitura && (
          <div>
            <Botao type="submit" carregando={salvando} textoCarregando="Salvando..." disabled={valor.trim() === String(empresa.limitePaginasVisao)}>Salvar</Botao>
          </div>
        )}
      </form>
    </Cartao>
  );
}
