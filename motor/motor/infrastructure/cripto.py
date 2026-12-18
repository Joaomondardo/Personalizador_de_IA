"""Decifra da credencial do provedor (contrato, seção 2).

Formato: `v1:<iv base64 12 bytes>:<tag base64 16 bytes>:<texto cifrado base64>`, AES-256-GCM, sem AAD.
"""

from __future__ import annotations

import base64

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

VERSAO = "v1"
TAMANHO_IV = 12
TAMANHO_TAG = 16


class CredencialInvalida(ValueError):
    """A credencial não está no formato do contrato ou não confere com a chave."""


class DecifradorAesGcm:
    def __init__(self, chave: bytes) -> None:
        if len(chave) != 32:
            raise ValueError("a chave AES-256 precisa ter 32 bytes")
        self._aes = AESGCM(chave)

    def decifrar(self, credencial_cifrada: str) -> str:
        partes = credencial_cifrada.split(":")
        if len(partes) != 4 or partes[0] != VERSAO:
            raise CredencialInvalida("formato de credencial desconhecido")
        try:
            iv, tag, cifrado = (base64.b64decode(p, validate=True) for p in partes[1:])
        except Exception:
            raise CredencialInvalida("credencial com base64 inválido") from None
        if len(iv) != TAMANHO_IV or len(tag) != TAMANHO_TAG:
            raise CredencialInvalida("tamanho de iv ou tag inválido")
        try:
            # A biblioteca espera o texto cifrado seguido da tag.
            return self._aes.decrypt(iv, cifrado + tag, None).decode("utf-8")
        except Exception:
            raise CredencialInvalida("credencial não confere com a chave") from None
