// Copie le .exe fabriqué par Tauri dans release/. Lancé par « npm run release ».
import fs from "node:fs";

const from = "src-tauri/target/release/desktop-launcher.exe";
const to = "release/Desktop Launcher.exe";
fs.mkdirSync("release", { recursive: true });
try {
  fs.copyFileSync(from, to);
} catch (error) {
  // Windows interdit de remplacer un programme ouvert, avec un code d'erreur qui varie.
  if (!fs.existsSync(from) || !fs.existsSync(to)) throw error;
  console.error(`\nDesktop Launcher est ouvert : ferme sa fenêtre, puis relance « npm run release ». (${error.code})`);
  process.exit(1);
}
console.log(`Prêt : ${to} (${(fs.statSync(to).size / 1024 ** 2).toFixed(1)} Mo)`);
