// Capturas de tela do guia do cliente, tiradas do "Guia funcional" do Mateus (21/12). Dados de demonstracao: nenhum dado de cliente real.
// Ficam em src (e nao em public) porque a imagem Docker do painel nao copia public: importadas assim, entram no build (.next/static).
import agentesBusca from './imagens/agentes-busca.jpg';
import baseTipoConteudo from './imagens/base-tipo-conteudo.jpg';
import conhecimentoPendencias from './imagens/conhecimento-pendencias.jpg';
import editorAcoes from './imagens/editor-acoes.jpg';
import editorPendenciaPublicar from './imagens/editor-pendencia-publicar.jpg';
import identidadeSaudacao from './imagens/identidade-saudacao.jpg';
import integracaoWebhook from './imagens/integracao-webhook.jpg';
import modeloFaixas from './imagens/modelo-faixas.jpg';
import objetivoSuporte from './imagens/objetivo-suporte.jpg';
import produtosServicos from './imagens/produtos-servicos.jpg';
import regrasTransferir from './imagens/regras-transferir.jpg';
import testarSimular from './imagens/testar-simular.jpg';

export interface ImagemGuia {
  src: string;
  width: number;
  height: number;
}

/** Nome usado em `BlocoImagem.arquivo` -> arquivo. */
export const IMAGENS_GUIA: Readonly<Record<string, ImagemGuia>> = {
  'agentes-busca': agentesBusca,
  'base-tipo-conteudo': baseTipoConteudo,
  'conhecimento-pendencias': conhecimentoPendencias,
  'editor-acoes': editorAcoes,
  'editor-pendencia-publicar': editorPendenciaPublicar,
  'identidade-saudacao': identidadeSaudacao,
  'integracao-webhook': integracaoWebhook,
  'modelo-faixas': modeloFaixas,
  'objetivo-suporte': objetivoSuporte,
  'produtos-servicos': produtosServicos,
  'regras-transferir': regrasTransferir,
  'testar-simular': testarSimular,
};
