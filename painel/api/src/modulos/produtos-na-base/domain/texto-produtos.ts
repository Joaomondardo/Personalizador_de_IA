import { createHash } from 'node:crypto';

/** O recorte que a base usa: sem espaços nas pontas. */
export const apararProdutos = (texto: string): string => texto.trim();

export const hashDoTexto = (textoAparado: string): string => createHash('sha256').update(textoAparado, 'utf8').digest('hex');
