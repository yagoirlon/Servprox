import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeServiceAreas,
  validateBusinessHours,
} from "./business-settings-form.js";

test("service areas are trimmed, deduplicated, and capped at the API limit", () => {
  const areas = Array.from({ length: 55 }, (_, index) => ` Area ${index} `);
  areas.splice(2, 0, "AREA 1", "");

  assert.deepEqual(normalizeServiceAreas(areas), Array.from({ length: 50 }, (_, index) => `Area ${index}`));
});

test("business hours require at least one work day", () => {
  assert.deepEqual(validateBusinessHours({ workDays: [], startTime: "08:00", endTime: "17:00" }), {
    workDays: "Escolha pelo menos um dia de trabalho.",
  });
});

test("business hours require a valid opening window", () => {
  assert.deepEqual(validateBusinessHours({ workDays: ["mon"], startTime: "17:00", endTime: "08:00" }), {
    endTime: "O horário de fechamento deve ser depois do horário de abertura.",
  });
  assert.deepEqual(validateBusinessHours({ workDays: ["mon"], startTime: "08:00", endTime: "17:00" }), {});
});
