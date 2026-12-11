// Debe coincidir con la key y la forma que escribe el script inline de layout.astro.
export const PENDING_AUTH_STORAGE_KEY = 'carta:pending-auth';

export type PendingAuthKind = 'recovery' | 'invite';

type PendingAuthStore = Partial<Record<PendingAuthKind, { at: number }>>;

function readStore(): PendingAuthStore {
  try {
    const raw = localStorage.getItem(PENDING_AUTH_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as PendingAuthStore;
  } catch {
    return {};
  }
}

export function setPendingAuth(kind: PendingAuthKind): void {
  try {
    const store = readStore();
    store[kind] = { at: Date.now() };
    localStorage.setItem(PENDING_AUTH_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // localStorage no disponible: el gate falla abierto (límite aceptado).
  }
}

export function hasPendingAuth(kind: PendingAuthKind): boolean {
  return Boolean(readStore()[kind]);
}

export function clearPendingAuth(kind?: PendingAuthKind): void {
  try {
    if (!kind) {
      localStorage.removeItem(PENDING_AUTH_STORAGE_KEY);
      return;
    }
    const store = readStore();
    delete store[kind];
    if (Object.keys(store).length === 0) {
      localStorage.removeItem(PENDING_AUTH_STORAGE_KEY);
    } else {
      localStorage.setItem(PENDING_AUTH_STORAGE_KEY, JSON.stringify(store));
    }
  } catch {
    // localStorage no disponible: no hay marca que limpiar.
  }
}

// Prioridad del gate: recovery antes que invite. Devuelve null si no hay marcador.
export function pendingAuthPath(): string | null {
  const store = readStore();
  if (store.recovery) return '/reset-password';
  if (store.invite) return '/accept-invite';
  return null;
}
