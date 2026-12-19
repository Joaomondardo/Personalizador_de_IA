// Modo real: lê a chave (sem nunca mostrar), garante o provedor da régua, carrega os preços e prepara o juiz.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ } from './ambiente.mjs';
import { caminhoDaChave, garantirProvedor, lerChave, modelosDaGrade } from './chave.mjs';
import { julgar } from './juiz.mjs';

export const ARQUIVO_CALIBRACAO = join(RAIZ, 'var', 'regua', 'calibracao-juiz.json');
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** `{ modelo: preco | null }` de regua/precos.json; sem o arquivo, null. */
export function lerPrecos() {
  const arq = join(RAIZ, 'regua', 'precos.json');
  if (!existsSync(arq)) return null;
  return JSON.parse(readFileSync(arq, 'utf8')).modelos ?? null;
}

export function lerCalibracao() {
  return existsSync(ARQUIVO_CALIBRACAO) ? JSON.parse(readFileSync(ARQUIVO_CALIBRACAO, 'utf8')) : null;
}

/** O juiz com até 2 novas tentativas (5 s e 20 s) em falha de infraestrutura. Depois disso, lança com `infra`. */
export function criarJulgador(chave, grade, { esperas = [5000, 20000] } = {}) {
  return async function julgarComTentativas(cenario, empresa, base, turnos, acoes) {
    for (let tentativa = 0; ; tentativa++) {
      try {
        return await julgar(chave, cenario, empresa, base, turnos, acoes, { modelo: grade.juiz.modelo, esforco: grade.juiz.esforco });
      } catch (e) {
        if (!e.infra || tentativa >= esperas.length) throw e;
        await esperar(esperas[tentativa]);
      }
    }
  };
}

/**
 * Devolve { provedorId, precos, julgar, juizCalibrado, chave }. `julgar(cenario, empresa, base, turnos, acoes)`.
 * Com `exigirCalibracao`, recusa rodar sem `var/regua/calibracao-juiz.json` (rode `--calibrar-juiz` antes).
 */
export async function prepararModoReal({ upp, env, grade, exigirCalibracao = true }) {
  const chave = lerChave(caminhoDaChave(env));
  const { provedorId } = await garantirProvedor(upp, chave, modelosDaGrade(grade));
  const calibracao = lerCalibracao();
  if (exigirCalibracao && !calibracao) throw new Error('O juiz ainda não foi calibrado. Rode antes: npm run regua -- --calibrar-juiz');
  return { provedorId, precos: lerPrecos(), julgar: criarJulgador(chave, grade), juizCalibrado: Boolean(calibracao?.calibrado), chave };
}
