import cron from "node-cron";

export function scheduleDailyCron(url: URL, secret: string) {
  return cron.schedule("0 9 * * *", async () => {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}` },
        redirect: "error",
        signal: AbortSignal.timeout(60_000),
      });
      await response.body?.cancel();

      if (!response.ok) {
        console.error(`Pemicu cron harian gagal (HTTP ${response.status}).`);
        return;
      }
      console.info("Cron harian selesai.");
    } catch (error) {
      console.error("Gagal menghubungi endpoint cron harian.", error);
    }
  }, { timezone: "Asia/Jakarta", noOverlap: true });
}
