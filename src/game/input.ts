export interface ModifierKeyState {
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
}

export function shouldIgnoreGameplayKey(e: ModifierKeyState): boolean {
  return e.metaKey || e.ctrlKey || e.altKey;
}
