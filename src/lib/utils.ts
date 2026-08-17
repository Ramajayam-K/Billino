export function cn(
  ...classes: Array<string | false | null | undefined>
) {
  return classes.filter(Boolean).join(" ");
}

export function initials(name: string) {
  return name
    .split(" ")
    .map((item) => item.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function createId() {
  return `usr-${Date.now()}`;
}

export function delay(ms = 650) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}