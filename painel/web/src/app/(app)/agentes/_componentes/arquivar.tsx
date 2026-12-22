import type { ReactNode } from 'react';

interface Textos {
  titulo: string;
  rotuloConfirmar: string;
  descricao: ReactNode;
  sucesso: string;
}

/**
 * Textos da confirmação de arquivar e de trazer de volta, na lista e no editor. Para a equipe Upp (`cliente`: nome da empresa), dizem de qual
 * cliente é o agente e se ele está no ar (DEV-361, 3.5 e 11). Textos aprovados pelo João em 21/12.
 */
export function textosDeArquivar(agente: { nome: string; versaoPublicada: { numero: number } | null }, voltar: boolean, cliente: string | null): Textos {
  const versao = agente.versaoPublicada?.numero;
  if (!cliente) {
    return voltar
      ? { titulo: 'Restaurar este agente?', rotuloConfirmar: 'Restaurar agente', descricao: <p>O agente volta para a lista. O histórico e a última versão publicada são preservados.</p>, sucesso: 'Agente restaurado.' }
      : {
          titulo: 'Arquivar este agente?',
          rotuloConfirmar: 'Arquivar agente',
          descricao: <p><strong>{agente.nome}</strong> deixa de atender novas conversas. O histórico e as versões publicadas ficam guardados, e você pode restaurá-lo depois.</p>,
          sucesso: 'Agente arquivado. O histórico foi preservado.',
        };
  }
  if (voltar) {
    return {
      titulo: `Reativar o agente ${agente.nome} do cliente ${cliente}?`,
      rotuloConfirmar: 'Reativar agente',
      descricao: versao ? <p><strong>Ele volta ao ar agora</strong>, com a versão {versao}.</p> : <p>Ele volta como rascunho e só atende depois de publicado.</p>,
      sucesso: 'Agente reativado.',
    };
  }
  return {
    titulo: `Arquivar o agente ${agente.nome} do cliente ${cliente}?`,
    rotuloConfirmar: 'Arquivar agente',
    descricao: versao ? (
      <p><strong>Este agente está no ar.</strong> Ele para de responder agora, inclusive nas conversas em andamento. O histórico e as versões ficam guardados.</p>
    ) : (
      <p>Este agente não está no ar: nenhuma conversa é afetada. O histórico fica guardado.</p>
    ),
    sucesso: 'Agente arquivado. O histórico foi preservado.',
  };
}
