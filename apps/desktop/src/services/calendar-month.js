import { calendarDay } from "./format";

export function calendarMonth(offset = 0) {
  const [year, month] = calendarDay().slice(0, 7).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1))
    .toISOString()
    .slice(0, 7);
}
