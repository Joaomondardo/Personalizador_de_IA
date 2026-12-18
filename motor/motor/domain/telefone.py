"""Máscara do telefone do contato no que o motor devolve em `detalhes` (SEC-R3). Funções puras, sem I/O e sem log.

Porte de `painel/api/src/modulos/atendimento/domain/services/telefone-no-rastro.ts` (a especificação; os mesmos casos estão em
`tests/test_telefone.py`). O motor mascara ANTES de cortar em 8.000 caracteres: um telefone na fronteira do corte não escapa mais e um
JSON cortado não perde a remoção por chave.

Duas camadas, sempre sobre a ESTRUTURA (nunca replace no JSON serializado):
1. Texto: o telefone do PRÓPRIO contato vira `[telefone removido]`, casando por dígitos com separadores opcionais, com ou sem `+`, com ou
   sem DDI 55, com ou sem DDD (sufixos de 8 a 11 dígitos) e com a variante do 9. Valor NUMÉRICO só muda quando é exatamente o número.
2. Chaves (argumentos e resultado de ferramenta): chave com nome de telefone some; par `{key|name|campo|chave|nome|label|field: <telefone>,
   value|valor: X}` fica com o valor trocado; string que é JSON é lida, limpa e serializada de novo. Percurso, leitura e
   serialização são ITERATIVOS (sem limite de recursão); acima de 10.000 níveis o trecho vira `[profundidade excedida]`.
"""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass
from typing import Any, Callable

MARCA_TELEFONE = "[telefone removido]"

# Chave de telefone por PALAVRA INTEIRA (a chave é dividida em snake, kebab, camelCase, PascalCase, espaço e ponto). Uma palavra casa quando é
# `tel|cel|fone|phone|telephone|celular|whatsapp|msisdn` (plural e dígitos finais opcionais, ex.: `tel2`, `phones`), opcionalmente com um prefixo
# fixo (`cellphone`, `homephone`, `workfone`), ou termina em `telefone(s)` (`contatotelefone`). `mobile` ISOLADO não é chave de telefone (ambíguo:
# `isMobile`, `mobile: true`); só `mobile` + `phone|number|tel|fone|celular` em palavras vizinhas (`mobile_number`, `mobileNumber`) ou colado
# (`mobilephone`). Subpalavra não casa: `microfone`, `headphone`, `hotel`, `telegram`, `celula`, `ddd` ficam de fora.
_PREFIXO_FONE = r"(?:home|work|cell|mobile|office|business|contact|contato|main|personal|comercial|residencial|fax)?"
_PALAVRA_TELEFONE = re.compile(
    rf"^(?:[a-z0-9]*telefones?|{_PREFIXO_FONE}(?:tel|cel|fone|phone|telephone|celular|whatsapp|msisdn)s?|celulares)[0-9]*$"
)
_APOS_MOBILE = frozenset({"phone", "number", "tel", "fone", "celular", "num", "numero"})
# Formas EMENDADAS (decisão 16/12/2026): palavra que TERMINA em `phone|fone|telefone` (plural e dígitos finais opcionais: `userphone`,
# `myphone`, `telefones2`), ou `phonenumber`/`telefono`, ou `telefone|fone|phone` + `celular|residencial|comercial|fixo`
# (`telefonecelular`, `fonecomercial`). Lista de exceções FIXA (não casam por terminação): microfone, microphone, headphone, saxophone,
# iphone, smartphone. Falso positivo aqui só remove uma chave do `detalhes` (falha fechada); falso negativo vaza telefone.
_EXCECOES_TERMINACAO = frozenset({"microfone", "microphone", "headphone", "saxophone", "iphone", "smartphone"})
_TERMINA_EM = ("phone", "fone", "telefone", "phonenumber", "telefono")
_COMECA_COM_QUALIFICADOR = re.compile(r"^(?:telefone|fone|phone)(?:celular|residencial|comercial|fixo)$")
_DIGITOS_FINAIS = "0123456789"

# Risco residual ACEITO (não mascarado): número em base64/hex/codificado, por extenso ou invertido, partido entre itens de lista ou de
# campos, com mais de 3 separadores seguidos, prefixo 0 colado a letra/hífen. Ver contrato/casos-mascara-telefone.json (`limitacao`).
_CAMEL = re.compile(r"([a-z0-9])([A-Z])")
_NAO_ALNUM = re.compile(r"[^a-z0-9]+")
_NAO_DIGITO = re.compile(r"[^0-9]")

_CAMPOS_NOME = ("key", "name", "campo", "chave", "nome", "label", "field")
_CAMPOS_VALOR = ("value", "valor")

# Até 3 separadores seguidos: espaço, ponto, hífen, parênteses, barra, sublinhado, hífens/travessões Unicode (U+2010 a U+2015), menos (U+2212),
# invisíveis (U+200B a U+200D, U+2060, U+FEFF, U+00AD) e hífens U+FF0D e U+FE58. Vírgula NÃO é separador.
_SEP = r"[\s().\-/_\u2010-\u2015\u2212\u200b-\u200d\u2060\ufeff\u00ad\uff0d\ufe58]{0,3}"

# Teto de caracteres processados por string (limita CPU); o excedente é descartado (o rastro corta em 8.000 de qualquer forma).
_MAX_CARACTERES_PROCESSADOS = 2_000_000


def _digitos_ascii(t: str) -> str:
    """Dígitos Unicode (\\p{Nd}: árabe-índicos, fullwidth etc.) viram ASCII, 1 para 1 (os índices continuam valendo no texto original)."""
    if t.isascii():
        return t
    return "".join(c if c.isascii() or not c.isdigit() else str(unicodedata.decimal(c, c)) for c in t)

_PROFUNDIDADE_MAXIMA = 10_000  # níveis de estrutura; acima, `[profundidade excedida]`
_NIVEL_JSON_EM_STRING_MAXIMO = 40  # JSON dentro de string dentro de string...: acima, só a máscara por texto
_NOS_MAXIMOS = 100_000  # teto de nós visitados por chamada (cíclico/compartilhado não explode)
_MARCA_PROFUNDO = "[profundidade excedida]"
MARCA_PROFUNDO_JSON = _MARCA_PROFUNDO
_MAIOR_INTEIRO_SEGURO = 2**53 - 1


def _palavras_da_chave(chave: str) -> list[str]:
    return [p for p in _NAO_ALNUM.split(_CAMEL.sub(r"\1 \2", chave).lower()) if p]


def _palavra_emendada_de_telefone(palavra: str) -> bool:
    base = palavra.rstrip(_DIGITOS_FINAIS)
    candidatas = (base, base[:-1]) if base.endswith("s") else (base,)
    for c in candidatas:
        if c in _EXCECOES_TERMINACAO:
            return False
    return any(c.endswith(_TERMINA_EM) or _COMECA_COM_QUALIFICADOR.match(c) is not None for c in candidatas)


def eh_chave_de_telefone(chave: str) -> bool:
    palavras = _palavras_da_chave(chave)
    candidatas = [*palavras, "".join(palavras)]
    if any(_PALAVRA_TELEFONE.match(p) or _palavra_emendada_de_telefone(p) for p in candidatas):
        return True
    return any(a == "mobile" and b in _APOS_MOBILE for a, b in zip(palavras, palavras[1:]))


def _lacunas(tamanho: int) -> set[int] | None:
    """Onde o separador pode aparecer numa variante curta (sem DDD); `None` = em qualquer posição."""
    if tamanho == 8:
        return {4}
    if tamanho == 9:
        return {1, 5}
    return None


def _juntar_com_separador(variante: str) -> str:
    lacunas = _lacunas(len(variante))
    return "".join(c if i == 0 else (_SEP if lacunas is None or i in lacunas else "") + c for i, c in enumerate(variante))


def _variantes_de_nono(digitos: str) -> list[str]:
    if len(digitos) < 10:
        return []
    nacional = digitos[-11:]
    if len(nacional) == 11 and nacional[2] == "9":
        return [nacional[:2] + nacional[3:]]
    if len(nacional) == 10 and nacional[2] in "6789":
        return [nacional[:2] + "9" + nacional[2:]]
    return []


def _variantes_do_telefone(digitos: str) -> list[str]:
    if len(digitos) < 6:
        return []
    variantes = {digitos}
    if len(digitos) >= 10:
        for n in range(8, min(11, len(digitos) - 1) + 1):
            variantes.add(digitos[-n:])
        variantes.update(_variantes_de_nono(digitos))
    return sorted(variantes, key=len, reverse=True)


def _padrao_do_telefone(digitos: str) -> re.Pattern[str] | None:
    variantes = _variantes_do_telefone(digitos)
    if not variantes:
        return None
    alternativas = "|".join(_juntar_com_separador(v) for v in variantes)
    a = rf"(?<![0-9])(?:(?:\+\s?)?55{_SEP})?(?:\+\s?)?\(?(?:{alternativas})(?![0-9])"
    b = rf"(?<![A-Za-z0-9_\-])0[0-9]{{0,2}}{_SEP}\(?(?:{alternativas})(?![A-Za-z0-9_])"
    return re.compile(f"{a}|{b}")


def _formas_numericas(digitos: str) -> frozenset[str]:
    """Formas exatas (só dígitos) para mascarar um valor NUMÉRICO igual ao telefone. 6 a 9 dígitos: só o número inteiro como o contato o tem
    (sem DDI/DDD/9 conhecidos); 10 ou mais: com/sem DDI 55 e variantes do 9. Nunca sufixos: inteiro apenas contido no número não muda."""
    if len(digitos) < 6:
        return frozenset()
    if len(digitos) < 10:
        return frozenset({digitos})
    formas = {digitos}
    nacional = digitos[2:] if len(digitos) >= 12 and digitos.startswith("55") else digitos
    if nacional != digitos:
        formas.add(nacional)
    if len(nacional) not in (10, 11):
        return frozenset(formas)
    for v in _variantes_de_nono(nacional):
        formas.add(v)
        formas.add(f"55{v}")
    return frozenset(formas)


class _ProfundidadeExcedida(Exception):
    pass


class _JsonInvalido(Exception):
    pass


_DECODIFICADOR = json.JSONDecoder()
_BRANCOS = " \t\n\r"


def _ler_json(s: str, teto: int = _PROFUNDIDADE_MAXIMA) -> Any:
    """Leitor de JSON ITERATIVO (pilha explícita): `json.loads` estoura a recursão perto de 1.000 níveis. Estrutura (`{`, `[`, `,`, `:`) é lida
    aqui; escalares e strings, pelo `raw_decode`. Lança `_JsonInvalido` ou `_ProfundidadeExcedida` (mais de `teto` níveis abertos)."""
    n = len(s)
    i = 0
    pilha: list[Any] = []  # containers abertos (dict ou list)
    chaves: list[Any] = []  # chave pendente de cada dict aberto (mesmo índice de `pilha`)
    estado = "V"  # V valor; VF valor ou `]`; K chave; KF chave ou `}`; D depois de um valor
    raiz: Any = None
    tem_raiz = False

    def anexar(v: Any) -> None:
        nonlocal raiz, tem_raiz
        if not pilha:
            raiz, tem_raiz = v, True
        elif isinstance(pilha[-1], list):
            pilha[-1].append(v)
        else:
            pilha[-1][chaves[-1]] = v

    while True:
        while i < n and s[i] in _BRANCOS:
            i += 1
        if i >= n:
            if estado == "D" and not pilha and tem_raiz:
                return raiz
            raise _JsonInvalido
        c = s[i]
        if tem_raiz and not pilha:
            raise _JsonInvalido  # lixo depois da raiz
        if estado in ("V", "VF"):
            if estado == "VF" and c == "]":
                pilha.pop()
                chaves.pop()
                estado, i = "D", i + 1
            elif c in "{[":
                novo: Any = {} if c == "{" else []
                anexar(novo)
                if len(pilha) >= teto:
                    raise _ProfundidadeExcedida
                pilha.append(novo)
                chaves.append(None)
                estado, i = ("KF" if c == "{" else "VF"), i + 1
            else:
                try:
                    v, i = _DECODIFICADOR.raw_decode(s, i)
                except ValueError as e:
                    raise _JsonInvalido from e
                anexar(v)
                estado = "D"
        elif estado in ("K", "KF"):
            if estado == "KF" and c == "}":
                pilha.pop()
                chaves.pop()
                estado, i = "D", i + 1
                continue
            if c != '"':
                raise _JsonInvalido
            try:
                k, i = _DECODIFICADOR.raw_decode(s, i)
            except ValueError as e:
                raise _JsonInvalido from e
            while i < n and s[i] in _BRANCOS:
                i += 1
            if i >= n or s[i] != ":":
                raise _JsonInvalido
            chaves[-1] = k
            estado, i = "V", i + 1
        else:  # D
            if not pilha:
                raise _JsonInvalido
            eh_lista = isinstance(pilha[-1], list)
            if c == ",":
                estado, i = ("V" if eh_lista else "K"), i + 1
            elif (c == "]" and eh_lista) or (c == "}" and not eh_lista):
                pilha.pop()
                chaves.pop()
                i += 1
            else:
                raise _JsonInvalido


def serializar_json(v: Any, limite: int | None = None) -> str:
    """JSON compacto (como `json.dumps(ensure_ascii=False, separators=(",", ":"), default=str)`) ITERATIVO: aguenta árvores de milhares de
    níveis. Com `limite`, para de gerar ao passar dele e devolve no máximo `limite` caracteres. Não trata ciclo (chame sobre árvore já limpa)."""
    partes: list[str] = []
    total = 0
    pilha: list[list[Any]] = []  # [iterador, fechamento, primeiro, eh_dict]

    def emitir(p: str) -> None:
        nonlocal total
        partes.append(p)
        total += len(p)

    def iniciar(x: Any) -> None:
        if isinstance(x, dict):
            emitir("{")
            pilha.append([iter(x.items()), "}", True, True])
        elif isinstance(x, (list, tuple)):
            emitir("[")
            pilha.append([iter(x), "]", True, False])
        else:
            emitir(json.dumps(x, ensure_ascii=False, default=str))

    iniciar(v)
    while pilha:
        topo = pilha[-1]
        try:
            item = next(topo[0])
        except StopIteration:
            emitir(topo[1])
            pilha.pop()
            continue
        if not topo[2]:
            emitir(",")
        topo[2] = False
        if topo[3]:
            k, x = item
            emitir(json.dumps(k if isinstance(k, str) else str(k), ensure_ascii=False) + ":")
        else:
            x = item
        iniciar(x)
        if limite is not None and total > limite:
            return "".join(partes)[:limite]
    saida = "".join(partes)
    return saida if limite is None else saida[:limite]


@dataclass(frozen=True)
class LimpezaTelefone:
    texto: Callable[[str], str]
    valor: Callable[[Any], Any]


def limpeza_de_telefone(telefone_contato: str | None) -> LimpezaTelefone:
    bruto = (telefone_contato or "").strip()
    digitos_do_contato = _NAO_DIGITO.sub("", bruto)
    padrao = _padrao_do_telefone(digitos_do_contato)
    formas = _formas_numericas(digitos_do_contato)

    def texto(t: str) -> str:
        if len(t) > _MAX_CARACTERES_PROCESSADOS:
            t = t[:_MAX_CARACTERES_PROCESSADOS]
        if padrao is not None:
            norm = _digitos_ascii(t)
            if norm is t:
                return padrao.sub(MARCA_TELEFONE, t)
            # Casa no texto com dígitos ASCII (mesmo comprimento) e troca os trechos no ORIGINAL.
            partes: list[str] = []
            fim = 0
            for m in padrao.finditer(norm):
                partes.append(t[fim : m.start()])
                partes.append(MARCA_TELEFONE)
                fim = m.end()
            partes.append(t[fim:])
            return "".join(partes)
        # Telefone sem dígitos suficientes (canal simulado): a string exata.
        return t.replace(bruto, MARCA_TELEFONE) if len(bruto) >= 6 else t

    def numero(v: int | float) -> Any:
        if not formas or isinstance(v, bool):
            return v
        if isinstance(v, float):
            if not v.is_integer():
                return v
            v_int = int(v)
        else:
            v_int = v
        return MARCA_TELEFONE if abs(v_int) <= _MAIOR_INTEIRO_SEGURO and str(v_int) in formas else v

    def texto_de_json(v: str, nivel_json: int) -> str | None:
        """String que é JSON: lida (iterativa), limpa e serializada de novo; `None` = não é JSON ou nada mudou (segue o texto original)."""
        if len(v) > _MAX_CARACTERES_PROCESSADOS or v.lstrip()[:1] not in ("{", "[") or nivel_json >= _NIVEL_JSON_EM_STRING_MAXIMO:
            return None
        try:
            lido = _ler_json(v)
        except _JsonInvalido:
            return None
        except _ProfundidadeExcedida:
            return MARCA_PROFUNDO_JSON
        limpo, mudou = limpar(lido, nivel_json + 1)
        # Nada mudou na estrutura: o texto original segue como veio (formatação preservada), mas com a máscara de TEXTO: chave repetida
        # (`{"a":"48 99999-0000","a":"ok"}`) some na leitura (vale a última) e o telefone ficaria no texto original.
        return serializar_json(limpo) if mudou else texto(v)

    def limpar(raiz: Any, nivel_json: int) -> tuple[Any, bool]:
        """Percurso ITERATIVO (pilha explícita, sem limite prático de recursão). Devolve (árvore limpa, algo mudou?)."""
        mudou = False
        nos = 0
        saida: list[Any] = [None]  # slot 0 recebe a raiz
        # tarefa: (destino, chave_ou_indice, valor, profundidade) ou (None, id, None, 0) = sair do nó (fim do caminho)
        pilha: list[tuple[Any, Any, Any, int]] = [(saida, 0, raiz, 0)]
        caminho: set[int] = set()
        while pilha:
            destino, pos, v, prof = pilha.pop()
            if destino is None:
                caminho.discard(pos)
                continue
            if isinstance(v, str):
                feito = texto_de_json(v, nivel_json)
                novo = feito if feito is not None else texto(v)
                mudou = mudou or novo != v
                destino[pos] = novo
                continue
            if isinstance(v, (int, float)):
                novo = numero(v)
                mudou = mudou or novo is not v and novo != v
                destino[pos] = novo
                continue
            if v is None or not isinstance(v, (dict, list, tuple)):
                destino[pos] = v
                continue
            nos += 1
            if prof >= _PROFUNDIDADE_MAXIMA or nos > _NOS_MAXIMOS or id(v) in caminho:
                destino[pos] = _MARCA_PROFUNDO
                mudou = True
                continue
            caminho.add(id(v))
            pilha.append((None, id(v), None, 0))
            if isinstance(v, (list, tuple)):
                filho: list[Any] = [None] * len(v)
                destino[pos] = filho
                for idx in range(len(v) - 1, -1, -1):
                    pilha.append((filho, idx, v[idx], prof + 1))
                mudou = mudou or isinstance(v, tuple)
                continue
            par_de_telefone = any(isinstance(v.get(c), str) and eh_chave_de_telefone(v[c]) for c in _CAMPOS_NOME)
            filho_d: dict[Any, Any] = {}
            destino[pos] = filho_d
            tarefas: list[tuple[Any, Any, Any, int]] = []
            for k_original, x in v.items():
                k = k_original if isinstance(k_original, str) else str(k_original)  # chave não-string também é checada e mascarada
                if eh_chave_de_telefone(k):
                    mudou = True
                    continue
                chave = texto(k)
                mudou = mudou or chave != k_original
                if par_de_telefone and k in _CAMPOS_VALOR:
                    filho_d[chave] = MARCA_TELEFONE
                    mudou = True
                else:
                    filho_d[chave] = None  # reserva a posição (ordem das chaves)
                    tarefas.append((filho_d, chave, x, prof + 1))
            pilha.extend(reversed(tarefas))
        return saida[0], mudou

    def valor(v: Any) -> Any:
        if isinstance(v, str):
            feito = texto_de_json(v, 0)
            return feito if feito is not None else texto(v)
        return limpar(v, 0)[0]

    return LimpezaTelefone(texto=texto, valor=valor)


def cortar_sem_partir_marca(texto: str, limite: int) -> str:
    """Corta em `limite` caracteres sem deixar um pedaço de `[telefone removido]` na ponta (recua até o `[` do marcador)."""
    if len(texto) <= limite:
        return texto
    for k in range(len(MARCA_TELEFONE) - 1, 0, -1):
        inicio = limite - k
        if inicio >= 0 and texto.startswith(MARCA_TELEFONE, inicio):
            return texto[:inicio]
    return texto[:limite]
