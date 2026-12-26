import { describe, expect, it } from 'vitest';
import { decryptBackup, encryptBackup } from '../crypto';

describe('encrypted backup (Web Crypto AES-GCM)', () => {
  it('round-trips JSON payload with the correct passphrase and fails with the wrong one', async () => {
    const payload = JSON.stringify({ test: 'tax-data', amount: 12345 });
    const encrypted = await encryptBackup(payload, 'strong-passphrase-123');
    expect(encrypted).not.toContain('tax-data');

    const decrypted = await decryptBackup(encrypted, 'strong-passphrase-123');
    expect(decrypted).toBe(payload);

    await expect(decryptBackup(encrypted, 'wrong-pass')).rejects.toThrow();
  });
});
