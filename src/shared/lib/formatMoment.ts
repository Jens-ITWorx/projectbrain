/**
 * One way to write a moment everywhere in the interface: "17 dec, 00:44" within the
 * current year, "21 nov 2025, 21:43" otherwise. Brussels time, 24-hour clock.
 */
export const formatMoment = (value: string | number | Date | undefined, now: Date = new Date()) => {
  if (value === undefined) return "tijdstip onbekend";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "tijdstip onbekend";
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleString("nl-BE", {
    timeZone: "Europe/Brussels",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
};
