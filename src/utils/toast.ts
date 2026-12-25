import { toast } from "sonner";

export const showSuccess = (message: string) => {
  toast.success(message);
};

const httpStatusTexts: Record<string, string> = {
  "not found": "Niet gevonden: deze functie is hier niet beschikbaar.",
  "internal server error": "Interne fout bij ProjectBrain.",
  "service unavailable": "ProjectBrain is tijdelijk niet bereikbaar.",
  "bad gateway": "ProjectBrain is tijdelijk niet bereikbaar.",
  "gateway timeout": "ProjectBrain antwoordde niet op tijd.",
  "unauthorized": "Je bent niet (meer) aangemeld.",
  "forbidden": "Je hebt geen toegang tot deze functie.",
  "failed to fetch": "Geen verbinding met ProjectBrain.",
};

/** Turns bare HTTP status texts from the server into a Dutch sentence; other messages pass through. */
export const humanizeErrorMessage = (message: string) => httpStatusTexts[message.trim().replace(/\.$/, "").toLowerCase()] ?? message;

export const showError = (message: string) => {
  const text = humanizeErrorMessage(message);
  // The same failure from several panels shows once, not stacked.
  toast.error(text, { id: `error:${text}` });
};

export const showLoading = (message: string) => {
  return toast.loading(message);
};

export const dismissToast = (toastId: string) => {
  toast.dismiss(toastId);
};
