import { randomInt } from "node:crypto";
import { setTimeout } from "node:timers/promises";

export type OutgoingMessage = { phone: string; message: string };
type SendMessage = (item: OutgoingMessage) => Promise<void>;

const maxPendingMessages = 1000;

export class WhatsAppQueue {
  private readonly pending: OutgoingMessage[] = [];
  private sendMessage?: SendMessage;
  private processing = false;
  private nextSendAt = 0;

  setSender(sender?: SendMessage) {
    this.sendMessage = sender;
    void this.drain();
  }

  enqueue(item: OutgoingMessage): boolean {
    if (!this.sendMessage || this.pending.length >= maxPendingMessages) return false;

    this.pending.push(item);
    void this.drain();
    return true;
  }

  private async drain() {
    if (this.processing) return;
    this.processing = true;
    try {
      while (this.sendMessage && this.pending.length > 0) {
        const delay = this.nextSendAt - performance.now();
        if (delay > 0) await setTimeout(Math.ceil(delay));

        const sender = this.sendMessage;
        if (!sender) return;
        const item = this.pending.shift()!;
        try {
          await sender(item);
        } catch (error) {
          console.error(`Pengiriman WhatsApp ke nomor berakhiran ${item.phone.slice(-4)} gagal.`, error);
        }
        this.nextSendAt = performance.now() + randomInt(2_000, 4_001);
      }
    } finally {
      this.processing = false;
    }
  }
}
