import { toast } from './dom';
import { TOAST_DURATION } from './config';

type ErrorContext = {
  module: string;
  action: string;
  originalError?: unknown;
};

/**
 * Handler d'erreurs global. Log l'erreur en console et affiche un toast
 * à l'utilisateur avec un message compréhensible.
 */
export function handleError({ module, action, originalError }: ErrorContext): void {
  console.error(`[${module}] ${action}:`, originalError);
  const message = originalError instanceof Error ? originalError.message : String(originalError);
  toast(`Erreur ${module} : ${action}`, TOAST_DURATION.error);
  // En dev, on log aussi le message technique
  if (import.meta.env.DEV && message) {
    console.debug(`Détail : ${message}`);
  }
}

/**
 * Wrapper pour exécuter une fonction de manière sûre avec gestion d'erreurs.
 */
export function safeExecute<T>(context: ErrorContext, fn: () => T): T | undefined {
  try {
    return fn();
  } catch (e) {
    handleError({ ...context, originalError: e });
    return undefined;
  }
}

/**
 * Wrapper async pour exécuter une fonction de manière sûre avec gestion d'erreurs.
 */
export async function safeExecuteAsync<T>(context: ErrorContext, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    handleError({ ...context, originalError: e });
    return undefined;
  }
}
