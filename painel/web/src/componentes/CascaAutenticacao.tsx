import type { ReactNode } from 'react';
import { Icone } from './Icone';
import { SimboloUppAI } from './SimboloUppAI';

interface Props {
  titulo: string;
  apoio?: ReactNode;
  children: ReactNode;
  /** Links e acoes secundarias abaixo do formulario. */
  acoes?: ReactNode;
}

/**
 * Tela de acesso em duas colunas (formulario ~25%, painel promocional no resto) a partir de 960px.
 * Abaixo disso o painel some inteiro (display:none). E uma ILHA CLARA: data-theme="light" no proprio
 * elemento fixa o tema claro na subarvore, independente da preferencia do usuario.
 */
export function CascaAutenticacao({ titulo, apoio, children, acoes }: Props) {
  return (
    <div className="auth-shell" data-theme="light">
      <div className="auth-shell__moldura">
        <main className="auth-shell__form-col" id="conteudo">
          <div className="auth-shell__form-inner">
            <div className="auth-shell__marca">
              <span className="u-topbar__logo" aria-hidden="true">
                <SimboloUppAI tamanho={32} />
              </span>
              Personalizador
            </div>
            <h1 className="auth-shell__titulo">{titulo}</h1>
            {apoio && <p className="auth-shell__apoio">{apoio}</p>}
            {children}
            {acoes && <div className="auth-shell__acoes">{acoes}</div>}
          </div>
        </main>
        <aside className="auth-shell__promo-col">
          <SimboloUppAI className="auth-shell__promo-decor" tamanho={128} />
          <div className="auth-shell__promo-inner">
            <h2 className="auth-shell__promo-titulo">Seu agente, do seu jeito.</h2>
            <p className="auth-shell__promo-text">
              O Personalizador reúne o que a sua empresa sabe e a forma como ela atende. Você ajusta o tom, escolhe as bases de conhecimento e testa as respostas antes de publicar.
            </p>
            <ul className="auth-shell__promo-lista">
              <li>
                <Icone nome="check" tamanho={20} />
                <span>Personalidade e regras de atendimento em um só lugar.</span>
              </li>
              <li>
                <Icone nome="check" tamanho={20} />
                <span>Bases de conhecimento da sua empresa, sempre separadas das demais.</span>
              </li>
              <li>
                <Icone nome="check" tamanho={20} />
                <span>Teste e histórico de versões antes de cada publicação.</span>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
