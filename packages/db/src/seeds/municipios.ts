import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import type { Db } from "../cliente.js";
import { municipio } from "../schema/index.js";

const csv = fileURLToPath(new URL("../../seeds/municipios.csv", import.meta.url));

/** Importa seeds/municipios.csv (sem aspas especiais: nomes não têm vírgula); pode rodar várias vezes. */
export async function semearMunicipios(db: Db) {
  const [, ...linhas] = (await readFile(csv, "utf8")).trim().split("\n");
  const registros = linhas.map((l) => {
    const [codigo, nome, uf, lat, lon, pop] = l.split(",");
    return {
      codigoIbge: Number(codigo),
      nome: nome!,
      uf: uf!,
      latitude: Number(lat),
      longitude: Number(lon),
      populacao: pop ? Number(pop) : null,
    };
  });
  for (let i = 0; i < registros.length; i += 500) {
    await db
      .insert(municipio)
      .values(registros.slice(i, i + 500))
      .onConflictDoUpdate({
        target: municipio.codigoIbge,
        set: {
          nome: sql`excluded."nome"`,
          uf: sql`excluded."uf"`,
          latitude: sql`excluded."latitude"`,
          longitude: sql`excluded."longitude"`,
          populacao: sql`excluded."populacao"`,
          atualizadoEm: sql`now()`,
        },
      });
  }
  return registros.length;
}
