# syntax=docker/dockerfile:1
# Motor de execução (Python 3.12 + uv). Contexto de build: motor
FROM python:3.12.16-slim-bookworm AS build
COPY --from=ghcr.io/astral-sh/uv:0.5 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app/motor
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

FROM python:3.12.16-slim-bookworm AS final
# socat: ponte TEMPORÁRIA (__main__.py:13 fixa o endereço 127.0.0.1; ver entrypoint.sh).
RUN apt-get update && apt-get install -y --no-install-recommends socat \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --system --uid 10001 --no-create-home motor
WORKDIR /app/motor
ENV PATH="/app/motor/.venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY --from=build /app/motor/.venv ./.venv
COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod 0755 /usr/local/bin/entrypoint.sh
# O código por último: um commit só de código troca só esta camada.
COPY motor ./motor
USER motor
EXPOSE 8101
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["python", "-m", "motor"]
