import { scheduleDailyCron } from "./cron.js";
import { createBotApp } from "./http.js";
import { WhatsAppQueue } from "./queue.js";
import { startWhatsApp } from "./whatsapp.js";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Isi ${name} sebelum menjalankan layanan WhatsApp.`);
  return value;
}

const apiKey = requiredEnv("WA_BOT_API_KEY");
const cronSecret = requiredEnv("CRON_SECRET");
const webAppUrl = new URL(requiredEnv("WEB_APP_URL"));
if (!["http:", "https:"].includes(webAppUrl.protocol) || webAppUrl.search || webAppUrl.hash) {
  throw new Error("WEB_APP_URL harus berupa URL HTTP(S) tanpa query atau fragmen.");
}
webAppUrl.pathname = `${webAppUrl.pathname.replace(/\/+$/, "")}/`;
const cronUrl = new URL("api/cron/daily", webAppUrl);

const host = process.env.HOST?.trim() || "127.0.0.1";
const port = Number(process.env.PORT ?? 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT harus berupa bilangan bulat antara 1 dan 65535.");
}

const queue = new WhatsAppQueue();
const whatsapp = startWhatsApp(queue);
const cron = scheduleDailyCron(cronUrl, cronSecret);
const server = createBotApp(apiKey, whatsapp.getStatus, queue).listen(port, host, () => {
  console.info(`Layanan WhatsApp mendengarkan di ${host}:${port}. Cron berjalan pukul 09.00 WIB.`);
});

function stop() {
  void cron.stop();
  whatsapp.close();
  server.close();
}

server.once("error", (error) => {
  console.error("Gagal menjalankan server WhatsApp.", error);
  process.exitCode = 1;
  stop();
});
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
