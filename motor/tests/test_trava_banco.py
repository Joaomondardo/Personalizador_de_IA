"""SEC-5: regressão da trava dos testes com banco (URLs fictícias, sem banco)."""

import os

import pytest
from trava_banco import exigir_banco_de_teste_local, problemas_da_trava

SENHA = "senha-ficticia-xyz"


def url(host: str, porta: str) -> str:
    return f"postgresql://usuario_ficticio:{SENHA}@{host}:{porta}/banco"


LOCAL = {
    "DATABASE_URL": url("127.0.0.1", "5452"),
    "DATABASE_URL_DONO": url("localhost", "5452"),
    "MOTOR_DATABASE_URL": url("[::1]", "5452"),
}


def test_sem_url_nao_interfere():
    assert problemas_da_trava({}) == []
    assert problemas_da_trava({"NODE_ENV": "production"}) == []


def test_aceita_urls_locais_na_porta_de_desenvolvimento():
    assert problemas_da_trava(LOCAL) == []


@pytest.mark.parametrize("nome", ["DATABASE_URL", "DATABASE_URL_DONO", "MOTOR_DATABASE_URL"])
def test_recusa_host_remoto(nome):
    p = problemas_da_trava({**LOCAL, nome: url("db.exemplo.com", "5452")})
    assert len(p) == 1 and nome in p[0]


@pytest.mark.parametrize("host", ["localhost.exemplo.com", "10.0.0.5", "127.0.0.1.exemplo.com"])
def test_recusa_host_que_so_parece_local(host):
    assert len(problemas_da_trava({**LOCAL, "DATABASE_URL": url(host, "5452")})) == 1


def test_porta_fora_do_padrao_so_com_liberacao():
    outra = {**LOCAL, "DATABASE_URL": url("127.0.0.1", "5432")}
    assert len(problemas_da_trava(outra)) == 1
    assert problemas_da_trava({**outra, "TESTE_BANCO_PORTAS_PERMITIDAS": "5432"}) == []
    assert len(problemas_da_trava({**outra, "TESTE_BANCO_PORTAS_PERMITIDAS": "5433, 5434"})) == 1


def test_recusa_producao_e_valor_invalido():
    assert len(problemas_da_trava({**LOCAL, "NODE_ENV": "production"})) == 1
    assert len(problemas_da_trava({**LOCAL, "DATABASE_URL": "isto-nao-e-url"})) == 1
    assert len(problemas_da_trava({**LOCAL, "DATABASE_URL": "http://127.0.0.1:5452/b"})) == 1


def test_mensagem_nunca_traz_segredo():
    with pytest.raises(RuntimeError) as erro:
        exigir_banco_de_teste_local({"DATABASE_URL": url("db.segredo.exemplo.com", "6543"), "NODE_ENV": "production"})
    msg = str(erro.value)
    assert "TRAVA DE TESTE" in msg and "DATABASE_URL" in msg
    for proibido in (SENHA, "usuario_ficticio", "segredo.exemplo", "6543", "postgresql://"):
        assert proibido not in msg


def test_ambiente_do_processo_atual_passa_na_trava():
    exigir_banco_de_teste_local(os.environ)
