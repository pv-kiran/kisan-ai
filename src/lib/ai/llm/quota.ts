import "server-only";

import type { ModelAlias } from "./settings";

// null means the provider has no such limit.
export type Quota = {
  rpm: number | null;
  tpm: number | null;
  rpd: number | null;
  tpd: number | null;
};

const KEYS = ["rpm", "tpm", "rpd", "tpd"] as const;
const MARGIN = 0.8; // stay below the provider's figure
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

// "rpm=10,tpm=8000,rpd=100,tpd=none". All four must be stated; anything else gives null.
export function parseQuota(text: string | undefined): Quota | null {
  const entries = new Map<string, string>();
  for (const part of (text ?? "").split(",")) {
    const [key = "", value = ""] = part.split("=").map((piece) => piece.trim());
    entries.set(key, value);
  }
  if (entries.size !== KEYS.length) return null;

  const quota: Quota = { rpm: null, tpm: null, rpd: null, tpd: null };
  for (const key of KEYS) {
    const value = entries.get(key);
    if (value === "none") continue;
    if (!value || !/^[1-9]\d*$/.test(value)) return null;
    quota[key] = Number(value);
  }
  return quota;
}

type Entry = { at: number; tokens: number };
export type Reservation =
  | { ok: true; settle: (totalTokens: number) => void }
  | { ok: false; retryAfterMs: number };

// Counters live in this process only: a restart forgets them, and each instance counts alone.
export function createQuotaState(now: () => number = Date.now) {
  const used = new Map<ModelAlias, Entry[]>();
  const cooling = new Map<ModelAlias, number>();
  let active = 0;

  return {
    // Returns a release function, or null when the generation limit is reached.
    acquire(limit: number): (() => void) | null {
      if (active >= limit) return null;
      active += 1;
      let held = true;
      return () => {
        if (held) active -= 1;
        held = false;
      };
    },

    cooldown(alias: ModelAlias, ms: number) {
      cooling.set(alias, Math.max(cooling.get(alias) ?? 0, now() + ms));
    },

    // Checks and records in one synchronous step, so two requests cannot take the same allowance.
    reserve(alias: ModelAlias, quota: Quota, tokens: number): Reservation {
      const time = now();
      const until = cooling.get(alias) ?? 0;
      if (until > time) return { ok: false, retryAfterMs: until - time };

      const entries = (used.get(alias) ?? []).filter((entry) => time - entry.at < DAY);
      used.set(alias, entries);
      const recent = entries.filter((entry) => time - entry.at < MINUTE);
      const sum = (list: Entry[]) => list.reduce((total, entry) => total + entry.tokens, 0);
      const over = (limit: number | null, value: number) =>
        limit !== null && value > Math.floor(limit * MARGIN);

      if (over(quota.rpd, entries.length + 1) || over(quota.tpd, sum(entries) + tokens)) {
        return { ok: false, retryAfterMs: entries[0] ? entries[0].at + DAY - time : DAY };
      }
      if (over(quota.rpm, recent.length + 1) || over(quota.tpm, sum(recent) + tokens)) {
        return { ok: false, retryAfterMs: recent[0] ? recent[0].at + MINUTE - time : MINUTE };
      }

      const entry = { at: time, tokens };
      entries.push(entry);
      return {
        ok: true,
        // Replaces the estimate with reported usage. Without a report the estimate stands.
        settle: (totalTokens) => {
          entry.tokens = totalTokens;
        },
      };
    },
  };
}

export type QuotaState = ReturnType<typeof createQuotaState>;
export const sharedQuotaState = createQuotaState();
