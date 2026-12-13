import { stdin, stdout } from "node:process";
import argon2 from "argon2";
import { criarDb, empresa, usuario, usuarioEmpresa } from "@abby-licit/db";

/** Lê uma linha do terminal sem ecoar os caracteres. */
function pedirSenha(pergunta: string): Promise<string> {
  return new Promise((resolve) => {
    stdout.write(pergunta);
    let senha = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const aoDigitar = (c: string) => {
      for (const ch of c) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", aoDigitar);
          stdout.write("\n");
          return resolve(senha);
        }
        if (ch === "\u0003") process.exit(130);
        if (ch === "\u007f") senha = senha.slice(0, -1);
        else senha += ch;
      }
    };
    stdin.on("data", aoDigitar);
  });
}

const [email, nome] = process.argv.slice(2);
if (!email || !nome) {
  console.error('Uso: npm run usuario:criar -- email "Nome"');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL (veja .env.example).");
  process.exit(1);
}
if (!stdin.isTTY) {
  console.error("Rode num terminal interativo: a senha é pedida sem aparecer na tela.");
  process.exit(1);
}
const senha = await pedirSenha("Senha (mín. 10 caracteres): ");
if (senha.length < 10 || senha !== (await pedirSenha("Repita a senha: "))) {
  console.error("Senha curta demais ou diferente da repetição.");
  process.exit(1);
}

const { db, pool } = criarDb(process.env.DATABASE_URL);
const [u] = await db
  .insert(usuario)
  .values({ email: email.trim().toLowerCase(), nome, senhaHash: await argon2.hash(senha) })
  .returning({ id: usuario.id });

const empresas = await db.select({ id: empresa.id }).from(empresa);
if (empresas.length === 1) {
  await db.insert(usuarioEmpresa).values({ usuarioId: u!.id, empresaId: empresas[0]!.id });
  console.log(`Usuário criado e ligado à empresa ${empresas[0]!.id}.`);
} else {
  console.log(
    `Usuário criado, mas há ${empresas.length} empresas: rode o seed (db:seed) e crie o vínculo em usuario_empresa.`,
  );
}
await pool.end();
