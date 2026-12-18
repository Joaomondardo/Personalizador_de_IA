import { BotaoLink, EstadoVazio, Pagina } from '@/componentes';

export default function NaoEncontrada() {
  return (
    <main id="conteudo" tabIndex={-1}>
      <Pagina>
        <EstadoVazio icone="busca" titulo="Página não encontrada" descricao="O endereço pode estar incorreto ou a página não existe mais." acao={<BotaoLink href="/agentes" variante="outline-primary">Ir para os agentes</BotaoLink>} />
      </Pagina>
    </main>
  );
}
