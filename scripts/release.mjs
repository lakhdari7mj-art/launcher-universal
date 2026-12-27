// Copie le .exe fabriqué par Tauri dans release/. Lancé par « npm run release ».
import fs from "node:fs";

const from = "src-tauri/target/release/desktop-launcher.exe";
const to = "release/Desktop Launcher.exe";
fs.mkdirSync("release", { recursive: true });
try {
  fs.copyFileSync(from, to);
} catch (error) {
  if (error.code !== "EBUSY" && error.code !== "EPERM") throw error;
  console.error(`Ferme Desktop Launcher, puis relance la commande : ${to} est en cours d'utilisation.`);
  process.exit(1);
}
console.log(`Prêt : ${to} (${(fs.statSync(to).size / 1024 ** 2).toFixed(1)} Mo)`);
