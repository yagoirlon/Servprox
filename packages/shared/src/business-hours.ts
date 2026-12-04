import type { BusinessHoursSettings } from "./business-settings.js";

export const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

export type BusinessHoursCheck = { ok: true } | { ok: false; error: string };

export interface ArrivalWindowInput {
  arrivalWindowStart?: string | null;
  arrivalWindowEnd?: string | null;
}

export type ArrivalWindowCheck =
  | { ok: true; window: { start: Date; end: Date } | null }
  | { ok: false; error: string };

function parseTimeToMinutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

interface LocalParts { weekdayKey: WeekdayKey; minutes: number; ymd: string }

function localParts(date: Date, timeZone: string): LocalParts {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(date);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  const key = weekday.slice(0, 3).toLowerCase();
  const [h, m] = time.split(":").map(Number);
  return {
    weekdayKey: (WEEKDAY_KEYS as readonly string[]).includes(key) ? (key as WeekdayKey) : "sun",
    minutes: h * 60 + m,
    ymd,
  };
}

/** Intervalo [início, fim) dentro de um único dia local e dentro do horário comercial. */
export function isWithinBusinessHours(startsAt: Date, endsAt: Date, hours: BusinessHoursSettings): BusinessHoursCheck {
  const open = parseTimeToMinutes(hours.startTime);
  const close = parseTimeToMinutes(hours.endTime);
  if (open === null || close === null || close <= open) return { ok: false, error: "Horário de funcionamento inválido nas configurações da empresa." };
  const start = localParts(startsAt, hours.timezone);
  const end = localParts(endsAt, hours.timezone);
  if (start.ymd !== end.ymd) return { ok: false, error: "O agendamento deve começar e terminar no mesmo dia." };
  if (!hours.workDays.includes(start.weekdayKey)) {
    const dayName = new Intl.DateTimeFormat("pt-BR", { timeZone: hours.timezone, weekday: "long" }).format(startsAt);
    return { ok: false, error: `A empresa não atende em ${dayName}.` };
  }
  if (start.minutes < open || end.minutes > close) {
    return { ok: false, error: `O agendamento está fora do horário de funcionamento (${hours.startTime}–${hours.endTime}).` };
  }
  return { ok: true };
}

export function validateArrivalWindow(
  input: ArrivalWindowInput,
  appointmentStartsAt: Date,
  hours: BusinessHoursSettings,
): ArrivalWindowCheck {
  const { arrivalWindowStart, arrivalWindowEnd } = input;
  if (!arrivalWindowStart && !arrivalWindowEnd) return { ok: true, window: null };
  if (!arrivalWindowStart || !arrivalWindowEnd) return { ok: false, error: "Informe o início e o fim da janela de chegada." };
  const start = new Date(arrivalWindowStart);
  const end = new Date(arrivalWindowEnd);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
    return { ok: false, error: "A janela de chegada deve ter datas válidas." };
  }
  if (end <= start) return { ok: false, error: "O fim da janela de chegada deve ser depois do início." };
  const startParts = localParts(start, hours.timezone);
  const appointmentParts = localParts(appointmentStartsAt, hours.timezone);
  if (startParts.ymd !== appointmentParts.ymd || localParts(end, hours.timezone).ymd !== appointmentParts.ymd) {
    return { ok: false, error: "A janela de chegada deve ser no mesmo dia do agendamento." };
  }
  if (!(start <= appointmentStartsAt && appointmentStartsAt < end)) {
    return { ok: false, error: "A janela de chegada deve incluir o horário de início da visita." };
  }
  const within = isWithinBusinessHours(start, end, hours);
  if (!within.ok) return within;
  return { ok: true, window: { start, end } };
}
