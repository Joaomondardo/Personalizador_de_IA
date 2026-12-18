import type { ReactNode } from 'react';
import { Botao } from './Botao';
import { Icone, type NomeIcone } from './Icone';
import { cx } from './util';

interface PropsVazio {
  /** area = area principal vazia (titulo text-base). tabela = titulo em negrito text-sm. cartao = titulo + descricao em widget. */
  nivel?: 'area' | 'tabela' | 'cartao';
  titulo: string;
  descricao?: ReactNode;
  icone?: NomeIcone;
  /** Botao ou link de acao (ex.: "Criar agente"). */
  acao?: ReactNode;
  /** Contorno tracejado para estado pequeno solto dentro de gaveta ou painel. */
  contorno?: boolean;
}

export function EstadoVazio({ nivel = 'area', titulo, descricao, icone = 'caixa', acao, contorno }: PropsVazio) {
  return (
    <div className={cx('u-empty', nivel === 'tabela' && 'u-empty--tabela', nivel === 'cartao' && 'u-empty--cartao', contorno && 'u-empty--sm')}>
      {nivel === 'area' && (
        <span className="u-empty__icone">
          <Icone nome={icone} tamanho={48} />
        </span>
      )}
      <p className="u-empty__titulo">{titulo}</p>
      {descricao && <p className="u-empty__desc">{descricao}</p>}
      {acao}
    </div>
  );
}

interface PropsErro {
  titulo?: string;
  mensagem?: string;
  aoTentarDeNovo?: () => void;
  tentando?: boolean;
}

/** Erro de carregamento (rede ou servidor), com "Tentar de novo". */
export function EstadoErro({ titulo = 'Não foi possível carregar', mensagem = 'Verifique sua conexão e tente de novo.', aoTentarDeNovo, tentando }: PropsErro) {
  return (
    <div className="u-empty" role="alert">
      <span className="u-empty__icone">
        <Icone nome="alerta" tamanho={48} />
      </span>
      <p className="u-empty__titulo">{titulo}</p>
      <p className="u-empty__desc">{mensagem}</p>
      {aoTentarDeNovo && (
        <Botao variante="outline-primary" icone="recarregar" onClick={aoTentarDeNovo} carregando={tentando}>
          Tentar de novo
        </Botao>
      )}
    </div>
  );
}

export function EstadoSemPermissao({ titulo = 'Sem permissão', mensagem = 'Seu perfil não tem acesso a esta área. Se você precisa dela, fale com quem administra a sua conta.', acao }: { titulo?: string; mensagem?: string; acao?: ReactNode }) {
  return (
    <div className="u-empty">
      <span className="u-empty__icone">
        <Icone nome="cadeado" tamanho={48} />
      </span>
      <p className="u-empty__titulo">{titulo}</p>
      <p className="u-empty__desc">{mensagem}</p>
      {acao}
    </div>
  );
}
