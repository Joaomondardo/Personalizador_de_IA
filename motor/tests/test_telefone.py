"""Máscara do telefone do contato (domain/telefone.py): espelha painel/.../tests/telefone-no-rastro.spec.ts (SEC-R3)."""

from __future__ import annotations

import json
import re
import subprocess
import sys
import time
from collections.abc import Callable
from pathlib import Path

import pytest

from motor.domain.telefone import MARCA_TELEFONE as M
from motor.domain.telefone import _NOS_MAXIMOS, cortar_sem_partir_marca, eh_chave_de_telefone, limpeza_de_telefone, serializar_json

# ---------- custo sem depender da carga da máquina ----------
# O que estes testes protegem: o tempo NÃO pode explodir com o tamanho do texto ou da estrutura (regex com retrocesso, percurso quadrático,
# recursão). Cronômetro de parede com limite fixo ("< 1 s") falha quando a máquina está ocupada, sem haver defeito. Aqui o que vale é:
#   - tempo de CPU do processo (`process_time`, não conta o tempo em que o sistema deixou o processo esperando) e o MENOR de várias amostras;
#   - a RAZÃO entre o custo de uma entrada 4 vezes maior e o da menor: linear dá 4; quadrático, 16; exponencial, muito mais. O limite é 8.
#   - o caso que trava de vez (retrocesso exponencial) é pego por um processo à parte com prazo bem folgado.
FATOR_DE_TAMANHO = 4
LIMITE_DA_RAZAO = 8  # linear = 4, quadrático = 16
PRAZO_DO_CASO_PATOLOGICO_S = 120


def _custo_de_cpu(f: Callable[[], object], chamadas: int = 1, amostras: int = 5) -> float:
    melhor = float("inf")
    for _ in range(amostras):
        t0 = time.process_time()
        for _ in range(chamadas):
            f()
        melhor = min(melhor, (time.process_time() - t0) / chamadas)
    return melhor


def _razao_de_custo(pequeno: Callable[[], object], grande: Callable[[], object], chamadas: int = 1) -> float:
    return _custo_de_cpu(grande, chamadas) / max(_custo_de_cpu(pequeno, chamadas), 1e-6)

L = limpeza_de_telefone("+5548999990000")


def _vaza(s: str) -> bool:
    return re.search(r"9999.?0000|99990000", s.replace(M, "")) is not None


FORMATOS = [
    ("+55 (48) 9 9999-0000", "completo com separadores"),
    ("55 48 99999 0000", "sem +"),
    ("(48) 99999-0000", "sem DDI"),
    ("99999-0000", "sem DDD"),
    ("9999-0000", "sem o 9"),
    ("99999 0000", "sem DDD, espaço"),
    ("9 9999-0000", "sem DDD, 9 separado"),
    ("048999990000", "zero de tronco"),
    ("0 48 99999-0000", "zero de tronco com separadores"),
    ("0 41 48 99999-0000", "operadora"),
    ("041 (48) 99999-0000", "operadora colada ao zero"),
    ("4899990000", "forma antiga sem o 9, contíguo"),
    ("48 9999-0000", "forma antiga sem o 9, separada"),
    ("(48) 9999-0000", "forma antiga sem o 9, parênteses"),
    ("+55 48 99999‑0000", "hífen U+2011"),
    ("48‒99999–0000", "U+2012 e U+2013"),
    ("48—99999―0000", "U+2014 e U+2015"),
    ("48−99999−0000", "sinal de menos U+2212"),
    ("48/99999/0000", "barra"),
    ("48_99999_0000", "sublinhado"),
    ("5548999990000@s.whatsapp.net", "JID"),
    ("tel:+55-48-99999-0000", "URI tel"),
    ("%2B5548999990000", "url-encoded"),
    ("4 8 9 9 9 9 9 0 0 0 0", "dígitos espaçados"),
    ("48.99999.0000", "pontos"),
    ("+55 48 99999—0000", "travessão"),
]


@pytest.mark.parametrize(("formato", "nome"), FORMATOS, ids=[n for _, n in FORMATOS])
def test_formatos_do_telefone_sao_mascarados(formato: str, nome: str) -> None:
    saida = L.texto(f"ligar {formato} hoje")
    assert not _vaza(saida), nome
    assert M in saida
    assert saida.startswith("ligar ") and saida.endswith(" hoje")


def test_contato_sem_o_9_tambem_mascara_a_forma_com_o_9() -> None:
    antigo = limpeza_de_telefone("4896663333")
    assert "6663" not in antigo.texto("fale em 48 99666-3333")
    assert "6663" not in antigo.texto("fale em 4896663333")


@pytest.mark.parametrize(
    "texto",
    [
        "CEP 99990-000",
        "total 9.999.0000",
        "pedido 15548999990000",
        "a1b2c3d4-0000-4000-8000-099990000aaa",
        "ab048999990000x",
    ],
)
def test_falsos_positivos_nao_mudam(texto: str) -> None:
    assert L.texto(texto) == texto


def test_menos_de_6_digitos_so_a_string_exata() -> None:
    curto = limpeza_de_telefone("12345")
    assert curto.texto("codigo 12345 e 123456") == "codigo 12345 e 123456"
    exato = limpeza_de_telefone("123456")
    assert exato.texto("a 123456 b 91234567") == f"a {M} b 91234567"


def test_numero_igual_ao_telefone_sob_chave_neutra_e_mascarado() -> None:
    assert L.valor({"contato": {"numero": 5548999990000}}) == {"contato": {"numero": M}}
    assert L.valor([48999990000]) == [M]


def test_forma_antiga_como_numero_com_e_sem_ddi() -> None:
    assert L.valor({"n": 4899990000}) == {"n": M}
    assert L.valor({"n": 554899990000}) == {"n": M}
    assert L.valor([48999990000, 4899990000]) == [M, M]


def test_sufixo_de_10_digitos_nao_e_o_telefone() -> None:
    assert L.valor({"n": 8999990000}) == {"n": 8999990000}
    assert L.valor({"n": 99990000}) == {"n": 99990000}


def test_contato_com_numero_antigo_de_10_digitos() -> None:
    antigo = limpeza_de_telefone("+554899990000")
    assert antigo.valor({"a": 4899990000, "b": 48999990000, "c": 554899990000, "d": 5548999990000}) == {k: M for k in "abcd"}
    assert antigo.valor({"n": 8999990000}) == {"n": 8999990000}


def test_string_numerica_igual_ao_telefone() -> None:
    assert L.valor({"numero": "5548999990000"}) == {"numero": M}


def test_ids_numericos_longos_e_uuid_nao_sao_corrompidos() -> None:
    entrada = {
        "id": 5548999990001,
        "outro": 15548999990000,
        "curto": 99990000,
        "pequeno": 42,
        "grande": 9007199254740993,
        "u": "a1b2c3d4-0000-4000-8000-099990000aaa",
        "ids": [1, 2, 3, 123456789012345],
        "f": 1.5,
        "b": True,
        "n": None,
    }
    assert L.valor(entrada) == entrada


def test_contato_com_menos_de_10_digitos_inteiro_exato_e_mascarado() -> None:
    curto = limpeza_de_telefone("99999-0000")  # 9 dígitos
    assert curto.valor({"n": 999990000, "l": [999990000]}) == {"n": M, "l": [M]}
    assert curto.valor({"n": 99990000.0}) == {"n": 99990000.0}
    assert limpeza_de_telefone("123456").valor([123456]) == [M]


def test_contato_curto_nao_corrompe_ids_diferentes_nem_inteiros_longos() -> None:
    curto = limpeza_de_telefone("999990000")
    entrada = {"a": 999990001, "b": 99999000, "c": 1999990000, "d": 9999900001, "e": 42, "f": 99999000012345}
    assert curto.valor(entrada) == entrada


def test_sem_telefone_nao_muda_nada() -> None:
    sem = limpeza_de_telefone(None)
    assert sem.texto("48 99999-0000") == "48 99999-0000"
    assert sem.valor({"telefone": "x", "id": 5}) == {"id": 5}, "chave de telefone some mesmo sem contato (regra do painel)"


# ---------- chaves ----------


@pytest.mark.parametrize(
    "chave", ["telefone", "telefone_comercial", "phoneNumber", "cellphone", "WhatsApp", "whatsapp", "tel2", "celular", "msisdn", "contatoTelefone"]
)
def test_chaves_de_telefone(chave: str) -> None:
    assert eh_chave_de_telefone(chave)


@pytest.mark.parametrize(
    "chave", ["Phone", "contactPhone", "phone_number", "tel", "ContatoTelefone", "mobile-phone", "mobile_number", "mobileNumber", "phone.1"]
)
def test_chaves_de_telefone_por_palavra(chave: str) -> None:
    assert eh_chave_de_telefone(chave)


@pytest.mark.parametrize(
    "chave", ["microfone", "microphone", "headphone", "isMobile", "mobile", "mobile_app", "hotel", "telegram", "ddd", "Microfone", "saxophone"]
)
def test_falsos_positivos_de_chave_nao_casam(chave: str) -> None:
    assert not eh_chave_de_telefone(chave)


@pytest.mark.parametrize("chave", ["hotel", "telegram", "telemetria", "celula", "celeste", "ddd", "id", "nome"])
def test_chaves_que_nao_sao_de_telefone(chave: str) -> None:
    assert not eh_chave_de_telefone(chave)


def test_chave_de_telefone_some_e_par_chave_valor_e_mascarado() -> None:
    saida = L.valor({"nome": "Ana", "telefone_comercial": "x", "campos": [{"key": "Telefone", "value": "123"}, {"name": "cidade", "value": "Rio"}]})
    assert saida == {"nome": "Ana", "campos": [{"key": "Telefone", "value": M}, {"name": "cidade", "value": "Rio"}]}


def test_string_json_e_lida_limpa_e_serializada_de_novo() -> None:
    s = json.dumps({"telefone": "+5548999990000", "outro": "fone 48999990000"})
    assert json.loads(L.valor(s)) == {"outro": f"fone {M}"}


def test_json_sem_mudanca_mantem_o_texto_original() -> None:
    s = '{"ok": true, "n": 3}'
    assert L.valor(s) == s


# ---------- profundidade ----------


def _profundo(n: int, folha: object) -> object:
    o = folha
    for _ in range(n):
        o = {"a": o}
    return o


def test_profundidade_extrema_nao_lanca_e_mascara() -> None:
    saida = L.valor(_profundo(10000, "tel 48999990000"))
    assert "99990000" not in serializar_json(saida)


def test_json_em_string_com_10000_niveis_nao_lanca() -> None:
    s = '{"a":' * 10000 + '"48999990000"' + "}" * 10000
    assert "99990000" not in str(L.valor(s))


def _json_profundo(n: int, tipo: str, folha: str = '"48999990000"') -> str:
    if tipo == "objeto":
        return '{"a":' * n + folha + "}" * n
    return "[" * n + folha + "]" * n


@pytest.mark.parametrize("n", [5000, 20000])
@pytest.mark.parametrize("tipo", ["objeto", "lista"])
def test_json_em_string_muito_fundo_sem_recursao(n: int, tipo: str) -> None:
    # a chave de telefone na folha (abaixo de 1.000 niveis a remocao por chave ja funcionava; aqui ela precisa continuar)
    folha = '{"telefone":"x","ok":"48999990000"}'
    saida = L.valor(_json_profundo(n, tipo, folha))
    if n <= 5000:
        assert '"telefone"' not in saida and "99990000" not in saida and M in saida
    else:
        assert saida == "[profundidade excedida]"


def test_objeto_python_muito_fundo_remove_chave_e_mascara() -> None:
    for n in (5000, 20000):
        saida = L.valor(_profundo(n, {"telefone": "x", "t": "48999990000"}))
        texto = serializar_json(saida)
        assert "99990000" not in texto and '"telefone"' not in texto
        assert (M in texto) == (n <= 5000) and (n <= 5000 or "[profundidade excedida]" in texto)


@pytest.mark.parametrize("n", [5000, 20000])
def test_lista_python_muito_funda(n: int) -> None:
    o: object = ["48999990000"]
    for _ in range(n):
        o = [o]
    assert "99990000" not in serializar_json(L.valor(o))


@pytest.mark.parametrize("n", [5000, 20000])
def test_json_dentro_de_json_fundo(n: int) -> None:
    interno = _json_profundo(n, "objeto", '{"telefone":"x","t":"48999990000"}')
    saida = L.valor({"dados": interno, "lista": [json.dumps({"x": interno})]})
    texto = serializar_json(saida)
    assert "99990000" not in texto and "telefone\\\"" not in texto and "\"telefone\"" not in texto


# O custo cresce em ritmo linear com a profundidade (abaixo do teto de 10.000 níveis, onde o percurso ainda trabalha): um percurso que
# reserializa ou recopia a árvore a cada nível seria quadrático e estouraria a razão.
PROFUNDIDADE_BASE = 1250


def _lista_python_funda(n: int) -> object:
    o: object = ["48999990000"]
    for _ in range(n):
        o = [o]
    return o


@pytest.mark.parametrize(
    ("nome", "montar"),
    [
        ("json em string, objetos", lambda n: _json_profundo(n, "objeto", '{"telefone":"x","ok":"48999990000"}')),
        ("json em string, listas", lambda n: _json_profundo(n, "lista", '{"telefone":"x","ok":"48999990000"}')),
        ("objeto python", lambda n: _profundo(n, {"telefone": "x", "t": "48999990000"})),
        ("lista python", _lista_python_funda),
        ("json dentro de json", lambda n: {"dados": _json_profundo(n, "objeto", '{"telefone":"x","t":"48999990000"}')}),
    ],
    ids=lambda v: v if isinstance(v, str) else "",
)
def test_custo_cresce_em_ritmo_linear_com_a_profundidade(nome: str, montar: Callable[[int], object]) -> None:
    pequeno, grande = montar(PROFUNDIDADE_BASE), montar(PROFUNDIDADE_BASE * FATOR_DE_TAMANHO)
    razao = _razao_de_custo(lambda: L.valor(pequeno), lambda: L.valor(grande))
    assert razao < LIMITE_DA_RAZAO, f"{nome}: custo {razao:.1f}x para {FATOR_DE_TAMANHO}x mais níveis (linear = {FATOR_DE_TAMANHO})"


def test_json_em_string_ate_1000_niveis_continua_igual() -> None:
    s = _json_profundo(900, "objeto", '{"phone":"x","t":"tel 48999990000"}')
    assert f'"t":"tel {M}"' in L.valor(s) and '"phone"' not in L.valor(s)


def test_leitor_json_iterativo_e_estrito() -> None:
    for ruim in ('{"a":1,}', "[1,2", '{"a" 1}', "[1] x", "{", '{"a":}', "[,]"):
        assert L.valor(ruim) == ruim
    assert json.loads(L.valor('{"a": [1, {"telefone": 2, "b": "48999990000"}]}')) == {"a": [1, {"b": M}]}


def test_serializador_iterativo_igual_ao_json_dumps() -> None:
    o = {"a": [1, 2.5, None, True, "é\n", {"b": []}], "c": {}, 1: "x"}
    assert serializar_json(o) == json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    assert serializar_json(o, 10) == json.dumps(o, ensure_ascii=False, separators=(",", ":"))[:10]


class _ObjetoContado(dict):  # type: ignore[type-arg]
    """Conta quantas vezes o percurso ABRE um objeto (`items()` é chamado uma vez por nó visitado)."""

    visitas = 0

    def items(self):  # type: ignore[no-untyped-def]
        _ObjetoContado.visitas += 1
        assert _ObjetoContado.visitas <= 2 * _NOS_MAXIMOS, "o percurso passou do teto de nós: o compartilhado estaria explodindo"
        return super().items()


def test_compartilhado_e_circular_nao_explodem() -> None:
    # Conta nós visitados em vez de medir segundos: sem o teto, 40 níveis com dois filhos iguais seriam 2**41 visitas.
    _ObjetoContado.visitas = 0
    c = _ObjetoContado(a=1)
    c["x"] = c
    c["y"] = c
    L.valor(c)
    assert _ObjetoContado.visitas == 1, "o ciclo é reconhecido na volta: o nó só é aberto uma vez"
    _ObjetoContado.visitas = 0
    comp: object = _ObjetoContado(v=1)
    for _ in range(40):
        comp = _ObjetoContado(p=comp, q=comp)
    L.valor(comp)
    assert 0 < _ObjetoContado.visitas <= _NOS_MAXIMOS


def test_circular_nao_lanca() -> None:
    c: dict = {"a": 1}
    c["self"] = c
    assert isinstance(L.valor(_profundo(60, c)), dict)


def test_raso_preserva_estrutura() -> None:
    assert L.valor({"a": {"b": [1, "x"]}}) == {"a": {"b": [1, "x"]}}


# ---------- corte sem partir o marcador ----------


def test_corte_nao_parte_o_marcador() -> None:
    texto = "a" * 7990 + M + "b" * 100
    for limite_dentro in range(7991, 7990 + len(M)):
        cortado = cortar_sem_partir_marca(texto, limite_dentro)
        assert cortado == "a" * 7990, "recuou até antes do marcador"
    assert cortar_sem_partir_marca(texto, 7990 + len(M)) == "a" * 7990 + M
    assert cortar_sem_partir_marca("x" * 20, 8) == "x" * 8
    assert cortar_sem_partir_marca("curto", 8000) == "curto"


# ---------- desempenho (ReDoS) ----------

CASOS_REDOS = [
    ("digitos repetidos", "9" * 8000),
    ("zeros", "0" * 8000),
    ("zeros e espacos", "0 " * 4000),
    ("quase-telefone com separadores", "4 8 9 9 9 9 9 0 0 0 " * 400),
    ("prefixo 55 repetido", "+55 (" * 1600),
    ("prefixo 0 repetido", "0 41 " * 1600),
    ("parenteses", "(((" * 2666),
    ("separadores unicode", "4‑8‑9" * 1600),
    ("quase match longo", ("5548999990" + "- ") * 660),
    ("barras e sublinhados", "48/_/99/_/99/_" * 570),
]


def _razao_do_texto(s: str) -> float:
    return _razao_de_custo(lambda: L.texto(s), lambda: L.texto(s * FATOR_DE_TAMANHO), chamadas=5)


@pytest.mark.parametrize(("nome", "s"), CASOS_REDOS, ids=[n for n, _ in CASOS_REDOS])
def test_redos_custo_cresce_em_ritmo_linear(nome: str, s: str) -> None:
    """A medição roda num processo à parte: retrocesso exponencial não termina nunca e travaria o próprio teste. O prazo (120 s; o normal leva
    milésimos) só existe para esse caso patológico, não para a velocidade da máquina. O que reprova o quadrático é a razão dos custos."""
    assert len(s) <= 8000
    raiz_do_motor = Path(__file__).resolve().parents[1]
    programa = (
        "import sys\n"
        "sys.path.insert(0, 'tests')\n"
        "import test_telefone as T\n"
        "print(T._razao_do_texto(dict(T.CASOS_REDOS)[sys.argv[1]]))\n"
    )
    try:
        resultado = subprocess.run(
            [sys.executable, "-c", programa, nome], text=True, capture_output=True, cwd=raiz_do_motor, timeout=PRAZO_DO_CASO_PATOLOGICO_S, check=False
        )
    except subprocess.TimeoutExpired:
        pytest.fail(f"{nome}: a máscara não terminou em {PRAZO_DO_CASO_PATOLOGICO_S} s (tempo explosivo)")
    assert resultado.returncode == 0, resultado.stderr[-500:]
    razao = float(resultado.stdout.strip().splitlines()[-1])
    assert razao < LIMITE_DA_RAZAO, f"{nome}: custo {razao:.1f}x para {FATOR_DE_TAMANHO}x mais texto (linear = {FATOR_DE_TAMANHO})"
