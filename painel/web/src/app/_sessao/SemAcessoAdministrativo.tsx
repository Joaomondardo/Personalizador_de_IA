'use client';

import { useEffect } from 'react';
import { Alerta, Botao, CascaAutenticacao, ValorCopiavel } from '@/componentes';
import { nomeExibido, type Sessao } from '../_tipos/acesso';

/**
 * Conta Upp sem papel administrativo (UPP_SEM_ACESSO, ou qualquer papel que o web nao conhece): a sessao existe, mas nao ha acesso
 * a dado nem a rota da Upp. Esta tela nao chama nenhuma rota administrativa e nao mostra menu. O identificador so aparece quando a
 * entrada foi assinada (a API so devolve `pessoa.id` nesse caso); sem assinatura nao ha o que um administrador possa conceder.
 */
export function SemAcessoAdministrativo({ sessao, aoSair, saindo }: { sessao: Sessao; aoSair: () => void; saindo: boolean }) {
  // WCAG 2.4.2: o titulo da aba acompanha o h1 (o da rota seria o da tela que a pessoa tentou abrir).
  useEffect(() => {
    document.title = 'Sem acesso administrativo · Personalizador';
  }, []);
  const identificador = sessao.assinada ? sessao.pessoa?.id : undefined;
  return (
    <CascaAutenticacao
      titulo="Sem acesso administrativo"
      apoio={`Você entrou como ${nomeExibido(sessao)}, mas esta pessoa ainda não tem acesso à área da Upp. Por isso o painel da Upp não mostra empresas, perfis nem nenhum outro dado.`}
      acoes={
        <Botao variante="outline-primary" onClick={aoSair} carregando={saindo}>
          Sair
        </Botao>
      }
    >
      {identificador ? (
        <div className="u-stack">
          <Alerta tom="info" titulo="O que falta">
            Um administrador (MASTER) da Upp precisa conceder o acesso a você. Envie a ele o seu identificador abaixo e confira com ele que é você mesmo. Depois da concessão, recarregue esta página (não precisa entrar de novo; pode levar alguns segundos).
          </Alerta>
          <ValorCopiavel valor={identificador} rotulo="Copiar identificador" mensagem="Identificador copiado." rotuloAcessivel="Seu identificador" />
        </div>
      ) : (
        <Alerta tom="info" titulo="O que falta">
          Este acesso foi aberto sem assinatura e por isso não pode receber permissão. Abra o painel de novo pelo acesso assinado da Upp. Se você não o tem, peça a um administrador da Upp.
        </Alerta>
      )}
    </CascaAutenticacao>
  );
}
