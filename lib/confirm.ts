export function confirmAction(text: string) {
  return new Promise<boolean>((resolve) => {
    window.dispatchEvent(new CustomEvent("fp-confirm", { detail: { text, resolve } }));
  });
}
