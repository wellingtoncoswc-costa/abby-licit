# Decisões

## Resultado do spike

Pendente: rodar `npm run spike` com a chave da API do Claude e colar o resumo aqui.

## Decisões

| Data | Decisão | Motivo |
| --- | --- | --- |
| 2026-12-13 | Armazenamento S3 do desenvolvimento: SeaweedFS (`chrislusf/seaweedfs`) no lugar de MinIO | A MinIO deixou de publicar imagens no Docker Hub e no quay.io (pull negado). Qualquer cliente S3 funciona igual. A escolha de produção continua para a T21 |
| 2026-12-13 | Portas do compose de desenvolvimento: Postgres 5442, Redis 6390, S3 9100, só em 127.0.0.1 | A máquina já roda outros projetos nas portas 5432, 6379 e 9000 |
| 2026-12-13 | Pacotes expõem o código-fonte (`exports` aponta para `src/index.ts`), sem referências de projeto do tsc | Não há build nem emissão (`noEmit`); `tsx` e `vitest` leem TypeScript direto. Cada pacote tem seu `typecheck` |

## URLs confirmadas

Nenhuma ainda.
