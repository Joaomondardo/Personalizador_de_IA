"""Só para o teste de ponta a ponta do painel (`motor-e2e.spec.ts`): sobe o motor de verdade, em demonstração, e grava as mensagens
que o modelo recebe, uma chamada por linha (JSON), no arquivo de `E2E_REGISTRO_MODELO`. O motor em si não muda: não há essa opção nele.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from motor.__main__ import main  # noqa: E402
from motor.infrastructure.modelo_demonstracao import ModeloDemonstracao  # noqa: E402

_gerar = ModeloDemonstracao._generate


def _gerar_e_registrar(self: ModeloDemonstracao, messages: list[Any], *args: Any, **kwargs: Any) -> Any:
    linha = json.dumps([{"tipo": m.type, "texto": str(m.content)} for m in messages], ensure_ascii=False)
    with open(os.environ["E2E_REGISTRO_MODELO"], "a", encoding="utf-8") as arquivo:
        arquivo.write(linha + "\n")
    return _gerar(self, messages, *args, **kwargs)


if __name__ == "__main__":
    ModeloDemonstracao._generate = _gerar_e_registrar  # type: ignore[method-assign]
    sys.exit(main())
