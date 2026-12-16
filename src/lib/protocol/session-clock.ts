import type {
  MarketSessionState,
  SessionClockSnapshot,
} from "@/lib/protocol/types";

interface EtParts {
  year: number;
  month: number;
  day: number;
  weekday: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  hour: number;
  minute: number;
  second: number;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function getEtParts(date: Date): EtParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const lookup = (type: string): string =>
    parts.find((p) => p.type === type)?.value ?? "0";

  const rawHour = Number(lookup("hour"));
  return {
    year: Number(lookup("year")),
    month: Number(lookup("month")),
    day: Number(lookup("day")),
    weekday: WEEKDAY_MAP[lookup("weekday")] ?? 0,
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(lookup("minute")),
    second: Number(lookup("second")),
  };
}

/**
 * Converts a wall-clock America/New_York date/time into exact UTC epoch seconds,
 * iteratively resolving EST (-05:00) vs EDT (-04:00) offset.
 */
function etWallClockToUtcSec(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second = 0
): number {
  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  // Start with a 5-hour EST guess and refine twice to land on exact America/New_York UTC instant
  let guessMs = targetAsUtcMs + 5 * 3600 * 1000;

  for (let i = 0; i < 3; i++) {
    const p = getEtParts(new Date(guessMs));
    const observedAsUtcMs = Date.UTC(
      p.year,
      p.month - 1,
      p.day,
      p.hour,
      p.minute,
      p.second
    );
    const diffMs = targetAsUtcMs - observedAsUtcMs;
    if (diffMs === 0) break;
    guessMs += diffMs;
  }

  return Math.floor(guessMs / 1000);
}

function addCalendarDays(
  year: number,
  month: number,
  day: number,
  deltaDays: number
): { year: number; month: number; day: number; weekday: number } {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays, 12, 0, 0));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
  };
}

function findNextTradingDayAt(
  et: EtParts,
  targetHour: number,
  targetMinute: number,
  includeTodayIfBefore: boolean
): number {
  const currentMinutes = et.hour * 60 + et.minute;
  const targetMinutes = targetHour * 60 + targetMinute;
  const isWeekday = et.weekday >= 1 && et.weekday <= 5;

  if (includeTodayIfBefore && isWeekday && currentMinutes < targetMinutes) {
    return etWallClockToUtcSec(
      et.year,
      et.month,
      et.day,
      targetHour,
      targetMinute,
      0
    );
  }

  let offset = 1;
  while (offset <= 7) {
    const candidate = addCalendarDays(et.year, et.month, et.day, offset);
    if (candidate.weekday >= 1 && candidate.weekday <= 5) {
      return etWallClockToUtcSec(
        candidate.year,
        candidate.month,
        candidate.day,
        targetHour,
        targetMinute,
        0
      );
    }
    offset++;
  }

  return etWallClockToUtcSec(
    et.year,
    et.month,
    et.day + 1,
    targetHour,
    targetMinute,
    0
  );
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

export function getNyseSessionClock(now: Date = new Date()): SessionClockSnapshot {
  const nowSec = Math.floor(now.getTime() / 1000);
  const et = getEtParts(now);
  const isWeekday = et.weekday >= 1 && et.weekday <= 5;
  const minutesOfDay = et.hour * 60 + et.minute;

  // NYSE schedule (America/New_York):
  // Regular session: 09:30 - 16:00 ET (570 - 960 min)
  // Extended hours:  04:00 - 09:30 ET (240 - 570 min) and 16:00 - 20:00 ET (960 - 1200 min)
  // Session locked:  20:00 - 04:00 ET and weekends
  let state: MarketSessionState = "SESSION_LOCKED";
  if (isWeekday && minutesOfDay >= 570 && minutesOfDay < 960) {
    state = "REGULAR_OPEN";
  } else if (
    isWeekday &&
    ((minutesOfDay >= 240 && minutesOfDay < 570) ||
      (minutesOfDay >= 960 && minutesOfDay < 1200))
  ) {
    state = "EXTENDED_HOURS";
  }

  // Next daily hardstop unlock bell is always the next 09:30 ET trading open
  const nextUnlockTimestamp = findNextTradingDayAt(et, 9, 30, true);

  // Next trading window open (09:30 ET if regular, or 04:00 ET if extended)
  let nextBellTimestamp = nextUnlockTimestamp;
  let nextBellLabel = "UNLOCK 09:30 ET";

  if (state === "REGULAR_OPEN") {
    nextBellTimestamp = etWallClockToUtcSec(et.year, et.month, et.day, 16, 0, 0);
    nextBellLabel = "CLOSE 16:00 ET";
  } else if (state === "EXTENDED_HOURS" && minutesOfDay < 570) {
    nextBellTimestamp = etWallClockToUtcSec(et.year, et.month, et.day, 9, 30, 0);
    nextBellLabel = "OPEN 09:30 ET";
  } else {
    nextBellTimestamp = nextUnlockTimestamp;
    nextBellLabel = "BELL 09:30 ET";
  }

  const countdownSec = Math.max(0, nextBellTimestamp - nowSec);
  const pad = (n: number) => String(n).padStart(2, "0");
  const etTimeFormatted = `${pad(et.hour)}:${pad(et.minute)}:${pad(et.second)} ET`;
  const etDateFormatted = `${et.year}-${pad(et.month)}-${pad(et.day)}`;

  return {
    state,
    etTimeFormatted,
    etDateFormatted,
    nextBellLabel,
    nextUnlockTimestamp,
    nextOpenTimestamp: nextUnlockTimestamp,
    countdownSec,
    countdownFormatted: formatCountdown(countdownSec),
    timestampMs: now.getTime(),
  };
}
