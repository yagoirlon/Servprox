// Runnable check (no DB, no installed deps needed):
//   node --test test/dispatch.test.ts
// Fase 4A — Dispatch: business-hours rule, arrival-window validation and
// the pure reassignment decision. The shared rules live in
// packages/shared/src/business-hours.ts and are imported by relative path
// so this test runs without the workspace node_modules, like brazil.test.ts.
// shouldRecordReassignment is imported from src/reassignments.ts, which
// only loads @ofp/db lazily inside recordReassignment, so importing it
// here does not need the database either.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isWithinBusinessHours,
  validateArrivalWindow,
  type BusinessHoursSettings,
} from "../../../packages/shared/src/business-hours.ts";
import { shouldRecordReassignment } from "../src/reassignments.ts";

const HOURS: BusinessHoursSettings = {
  timezone: "America/Sao_Paulo",
  workDays: ["mon", "tue", "wed", "thu", "fri"],
  startTime: "08:00",
  endTime: "17:00",
};

// 2026-12-07 is a Monday; 2026-12-06 is a Sunday. São Paulo is UTC-3 in
// December, so 09:00 local = 12:00 UTC. All inputs are ISO UTC strings.
const monday = (utc: string) => new Date(`2026-12-07T${utc}:00Z`);
const sunday = (utc: string) => new Date(`2026-12-06T${utc}:00Z`);

test("business hours: weekday inside the shift is ok", () => {
  assert.deepEqual(isWithinBusinessHours(monday("12:00"), monday("13:00"), HOURS), { ok: true });
});

test("business hours: starting before opening is rejected", () => {
  const result = isWithinBusinessHours(monday("10:59"), monday("12:00"), HOURS);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /fora do horário de funcionamento/);
});

test("business hours: ending exactly at closing is ok", () => {
  assert.deepEqual(isWithinBusinessHours(monday("19:00"), monday("20:00"), HOURS), { ok: true });
});

test("business hours: ending after closing is rejected", () => {
  const result = isWithinBusinessHours(monday("19:30"), monday("20:01"), HOURS);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /fora do horário de funcionamento/);
});

test("business hours: full shift 08:00–17:00 is ok", () => {
  assert.deepEqual(isWithinBusinessHours(monday("11:00"), monday("20:00"), HOURS), { ok: true });
});

test("business hours: Sunday is rejected", () => {
  const result = isWithinBusinessHours(sunday("12:00"), sunday("13:00"), HOURS);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /não atende em domingo/);
});

test("business hours: 09:00 UTC is 06:00 in São Paulo, outside the shift", () => {
  const result = isWithinBusinessHours(monday("09:00"), monday("10:00"), HOURS);
  assert.equal(result.ok, false);
});

test("business hours: 12:00 UTC is 09:00 in São Paulo, inside the shift", () => {
  assert.deepEqual(isWithinBusinessHours(monday("12:00"), monday("13:00"), HOURS), { ok: true });
});

test("arrival window: only the start is an error", () => {
  const result = validateArrivalWindow(
    { arrivalWindowStart: "2026-12-07T11:00:00Z" },
    monday("12:00"),
    HOURS,
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /início e o fim/);
});

test("arrival window: end before start is an error", () => {
  const result = validateArrivalWindow(
    { arrivalWindowStart: "2026-12-07T12:00:00Z", arrivalWindowEnd: "2026-12-07T11:00:00Z" },
    monday("12:00"),
    HOURS,
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /depois do início/);
});

test("arrival window: window on another day is an error", () => {
  const result = validateArrivalWindow(
    { arrivalWindowStart: "2026-12-08T11:00:00Z", arrivalWindowEnd: "2026-12-08T13:00:00Z" },
    monday("12:00"),
    HOURS,
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /mesmo dia/);
});

test("arrival window: window that does not contain the visit start is an error", () => {
  const result = validateArrivalWindow(
    { arrivalWindowStart: "2026-12-07T13:00:00Z", arrivalWindowEnd: "2026-12-07T14:00:00Z" },
    monday("12:00"),
    HOURS,
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /incluir o horário de início/);
});

test("arrival window: valid window 08:00–10:00 for a 09:00 visit is ok", () => {
  const result = validateArrivalWindow(
    { arrivalWindowStart: "2026-12-07T11:00:00Z", arrivalWindowEnd: "2026-12-07T13:00:00Z" },
    monday("12:00"),
    HOURS,
  );
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.window, {
      start: new Date("2026-12-07T11:00:00Z"),
      end: new Date("2026-12-07T13:00:00Z"),
    });
  }
});

test("arrival window: window outside business hours is an error", () => {
  const result = validateArrivalWindow(
    { arrivalWindowStart: "2026-12-07T19:00:00Z", arrivalWindowEnd: "2026-12-07T21:00:00Z" },
    monday("19:30"),
    HOURS,
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /fora do horário de funcionamento/);
});

test("arrival window: no window is ok with window null", () => {
  const result = validateArrivalWindow({}, monday("12:00"), HOURS);
  assert.deepEqual(result, { ok: true, window: null });
});

test("reassignment: different technicians (including null ↔ id) record a row", () => {
  assert.equal(shouldRecordReassignment("tech-a", "tech-b"), true);
  assert.equal(shouldRecordReassignment(null, "tech-b"), true);
  assert.equal(shouldRecordReassignment("tech-a", null), true);
});

test("reassignment: same technician (including both null) records nothing", () => {
  assert.equal(shouldRecordReassignment("tech-a", "tech-a"), false);
  assert.equal(shouldRecordReassignment(null, null), false);
});
