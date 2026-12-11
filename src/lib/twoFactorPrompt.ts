/**
 * "Protect your admin account" modal: shown at most once per sign-in session.
 * The flag lives in sessionStorage and is cleared on sign-out and on every sign-in, so
 * "remind me later" lasts until the next sign-in. It holds no personal data.
 */
const KEY = "admin-2fa-prompt-seen";

export function twoFactorPromptSeen(): boolean {
  try {
    return window.sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function markTwoFactorPromptSeen(): void {
  try {
    window.sessionStorage.setItem(KEY, "1");
  } catch {
    /* private mode: the modal may show again on reload, which is harmless */
  }
}

export function clearTwoFactorPromptSeen(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Where "Turn on two-step verification" goes: the profile page, with the card in view. */
export const TWO_FACTOR_SETTINGS_PATH = "/profile#two-factor";
