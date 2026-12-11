import { describe, expect, it } from 'vitest';
import { ElectionTransferCryptoAdapter } from '../../../services/electionTransferCryptoAdapter';
import { createCompleteElectionTransferPayload } from '../../helpers/electionTransferFixture';

function payload() {
  return createCompleteElectionTransferPayload();
}

describe('ElectionTransferCryptoAdapter', () => {
  it('roundtrips a protected election package using the shared authenticated transfer primitive', async () => {
    const adapter = new ElectionTransferCryptoAdapter();
    const source = payload();
    const envelope = await adapter.encrypt(source, 'eine ausreichend lange Wahlakten-Passphrase');
    expect(await adapter.decrypt(envelope, 'eine ausreichend lange Wahlakten-Passphrase')).toEqual(source);
  });

  it('rejects a wrong passphrase and authenticated-envelope manipulation', async () => {
    const adapter = new ElectionTransferCryptoAdapter();
    const envelope = await adapter.encrypt(payload(), 'eine ausreichend lange Wahlakten-Passphrase');
    await expect(adapter.decrypt(envelope, 'falsche ausreichend lange Passphrase')).rejects.toThrow();
    await expect(adapter.decrypt({ ...envelope, packageId: 'election_manipulated' }, 'eine ausreichend lange Wahlakten-Passphrase')).rejects.toThrow();
  });

  it('rejects unsupported format versions and weakened KDF parameters before decryption', async () => {
    const adapter = new ElectionTransferCryptoAdapter();
    const passphrase = 'eine ausreichend lange Wahlakten-Passphrase';
    const envelope = await adapter.encrypt(payload(), passphrase);
    expect(envelope.crypto.kdf).toBe('scrypt');
    if (envelope.crypto.kdf !== 'scrypt') throw new Error('Test erwartet ein scrypt-Envelope.');

    await expect(adapter.decrypt({ ...envelope, version: envelope.version + 1 }, passphrase)).rejects.toThrow();
    await expect(adapter.decrypt({
      ...envelope,
      crypto: {
        algorithm: 'aes-256-gcm',
        kdf: 'scrypt',
        kdfParams: { N: 1_024, r: 8, p: 1, maxmem: 268_435_456 },
        salt: envelope.crypto.salt,
        iv: envelope.crypto.iv,
        tag: envelope.crypto.tag,
      },
    }, passphrase)).rejects.toThrow();
  });

  it('rejects a payload whose manifest no longer authenticates every transferred entity', async () => {
    const adapter = new ElectionTransferCryptoAdapter();
    const source = payload();
    source.data.sbv_elections = [{ id: 'election-1', status: 'voting' }];

    await expect(adapter.encrypt(source, 'eine ausreichend lange Wahlakten-Passphrase')).rejects.toThrow();
  });
});
