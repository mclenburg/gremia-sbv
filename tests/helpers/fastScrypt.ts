import { vi } from 'vitest';
import type * as NodeCrypto from 'node:crypto';

type ScryptOptions = NodeCrypto.ScryptOptions | undefined;
type ScryptCallback = (error: Error | null, derivedKey: Buffer) => void;

/** Kosten der Ersatzableitung: echtes scrypt, aber mit 1 MiB statt 128 MiB. */
const FAST_PARAMS = { N: 1024, r: 8, p: 1 } as const;

/**
 * Ersetzt in einer Testdatei die teure scrypt-Ableitung durch eine billige, aber weiterhin echte und
 * deterministische scrypt-Ableitung. Die ursprünglichen Parameter fließen in das Salz ein, sodass
 * unterschiedliche Parameter weiterhin unterschiedliche Schlüssel ergeben (wichtig für KDF-Upgrades).
 * Ungültige Parameter reicht der Ersatz unverändert an Node durch, damit Fehlerpfade echt bleiben.
 *
 * Nur für Dateien, die Tresor-, Übergabe- oder Sicherungsverhalten prüfen, nicht die KDF-Stärke.
 * Verwendung (vi.mock wird an den Dateianfang gehoben):
 *   vi.mock('node:crypto', async () => (await import('../../helpers/fastScrypt')).fastScryptCrypto());
 */
export async function fastScryptCrypto(): Promise<typeof NodeCrypto> {
  const actual = await vi.importActual<typeof NodeCrypto>('node:crypto');

  const substitute = (salt: NodeCrypto.BinaryLike, options: ScryptOptions): [Buffer, NodeCrypto.ScryptOptions] | undefined => {
    const n = options?.N ?? options?.cost ?? 16384;
    if (!Number.isInteger(n) || n < 16384 || (n & (n - 1)) !== 0) return undefined;
    const saltBuffer = typeof salt === 'string' ? Buffer.from(salt) : Buffer.from(salt as Uint8Array);
    return [Buffer.concat([saltBuffer, Buffer.from(`|${JSON.stringify(options ?? null)}`)]), FAST_PARAMS];
  };

  function scryptSync(password: NodeCrypto.BinaryLike, salt: NodeCrypto.BinaryLike, keylen: number, options?: NodeCrypto.ScryptOptions): Buffer {
    const fast = substitute(salt, options);
    return fast ? actual.scryptSync(password, fast[0], keylen, fast[1]) : actual.scryptSync(password, salt, keylen, options);
  }

  function scrypt(password: NodeCrypto.BinaryLike, salt: NodeCrypto.BinaryLike, keylen: number, optionsOrCallback: ScryptOptions | ScryptCallback, maybeCallback?: ScryptCallback): void {
    const options = typeof optionsOrCallback === 'function' ? undefined : optionsOrCallback;
    const callback = (typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback) as ScryptCallback;
    const fast = substitute(salt, options);
    if (fast) actual.scrypt(password, fast[0], keylen, fast[1], callback);
    else actual.scrypt(password, salt, keylen, options ?? {}, callback);
  }

  return { ...actual, default: { ...actual, scrypt, scryptSync }, scrypt, scryptSync } as typeof NodeCrypto;
}
