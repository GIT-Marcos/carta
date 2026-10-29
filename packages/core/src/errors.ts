export type BaseErrorKind = 'session' | 'permission' | 'network' | 'unknown';

export interface BaseError {
  kind: BaseErrorKind;
  code: string | null;
  cause: unknown;
}

function codeOf(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

export function classifyBaseError(error: unknown): BaseError {
  const code = codeOf(error);

  if (code === 'PGRST301' || code === 'PGRST302' || code === 'PGRST303') {
    return { kind: 'session', code, cause: error };
  }
  if (code === '42501') {
    return { kind: 'permission', code, cause: error };
  }
  if (error instanceof TypeError || code === '') {
    return { kind: 'network', code, cause: error };
  }
  return { kind: 'unknown', code, cause: error };
}
