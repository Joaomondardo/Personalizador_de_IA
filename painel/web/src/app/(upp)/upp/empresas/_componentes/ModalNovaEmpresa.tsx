'use client';

import { useEffect, useState } from 'react';
import { Alerta, Botao, Campo, Entrada, Modal, useToast } from '@/componentes';
import { codigoDeErro, errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { empresasApi, type EmpresaUpp } from '../../../../_api/empresas';
import { normalizarCompany } from '../../../../_sessao/company';
import { useSessao } from '../../../../_sessao/ProvedorSessao';

export function ModalNovaEmpresa({ aberto, aoFechar, aoCriada }: { aberto: boolean; aoFechar: () => void; aoCriada: (e: EmpresaUpp) => void }) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [company, setCompany] = useState('');
  const [nome, setNome] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [local, setLocal] = useState<Record<string, string>>({});

  useEffect(() => {
    if (aberto) {
      setCompany('');
      setNome('');
      setErro(null);
      setLocal({});
    }
  }, [aberto]);

  const emUso = codigoDeErro(erro) === 'COMPANY_EM_USO';
  const campos: Record<string, string | undefined> = { ...errosPorCampo(erro), ...(emUso ? { company: 'Já existe uma empresa com este identificador.' } : {}) };
  const geral = erro && !emUso && Object.keys(campos).length === 0 ? mensagemDeErro(erro) : null;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    const uuid = normalizarCompany(company);
    if (uuid && /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(uuid)) l.company = 'Esse identificador (só zeros) é um exemplo, não uma conta real. Cole o código da conta no Uppchannel.';
    else if (!uuid) l.company = 'Informe o identificador da conta no Uppchannel (um código como 123e4567-e89b-12d3-a456-426614174000).';
    if (nome.trim().length < 2) l.nome = 'Informe o nome da empresa.';
    setLocal(l);
    if (Object.keys(l).length || !uuid) return;
    setSalvando(true);
    setErro(null);
    try {
      const r = await empresasApi.criar({ company: uuid, nome: nome.trim() });
      toast.sucesso('Empresa criada. Confira o limite de agentes e, quando estiver pronta, libere o acesso.');
      aoCriada(r);
    } catch (err) {
      if (!tratarErro(err)) setErro(err);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      bloqueado={salvando}
      titulo="Nova empresa"
      descricao="A empresa nasce com o acesso desligado. As pessoas dela entram pelo Uppchannel, que abre o painel da conta informada aqui. Libere o acesso depois de configurar."
      rodape={
        <>
          <Botao variante="secondary" onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form="form-nova-empresa" carregando={salvando} textoCarregando="Criando...">Criar empresa</Botao>
        </>
      }
    >
      <form id="form-nova-empresa" onSubmit={enviar} noValidate>
        {geral && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="danger">{geral}</Alerta></div>}
        <Campo rotulo="Identificador da conta no Uppchannel" obrigatorio erro={local.company ?? campos.company} ajuda="O código da conta da empresa no Uppchannel. Depois de criada, a empresa não muda de identificador.">
          <Entrada value={company} onChange={(e) => setCompany(e.target.value)} autoComplete="off" spellCheck={false} placeholder="00000000-0000-0000-0000-000000000000" />
        </Campo>
        <Campo rotulo="Nome da empresa" obrigatorio erro={local.nome ?? campos.nome} contador={{ atual: nome.length, max: 120 }}>
          <Entrada value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" />
        </Campo>
      </form>
    </Modal>
  );
}
