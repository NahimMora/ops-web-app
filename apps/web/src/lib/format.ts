export function confirmed(value: string) {
  return window.confirm(value);
}

export function humanize(value: unknown) {
  return String(value ?? "—").replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
