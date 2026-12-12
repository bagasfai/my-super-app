import { describe, expect, it } from "vitest";
import { pillText } from "@/components/SyncPill";
import type { OutboxItem } from "@/lib/outbox";

const it_ = (status: "pending" | "failed") => ({ status }) as OutboxItem;

describe("sync pill", () => {
  it("says what the user needs to know, most urgent first", () => {
    expect(pillText(false, [])).toBeNull();
    expect(pillText(true, [])).toBe("Offline");
    expect(pillText(true, [it_("pending"), it_("pending")])).toBe("2 belum terkirim");
    expect(pillText(false, [it_("pending")])).toBe("Mengirim 1");
    expect(pillText(true, [it_("pending"), it_("failed")])).toBe("1 gagal terkirim");
  });
});
