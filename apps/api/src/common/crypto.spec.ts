import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret } from './crypto';

describe('crypto helpers', () => {
  const hexKey = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  it('encrypts and decrypts secrets round-trip using a 64-char hex key', () => {
    const token = 'ghp_exampleSuperSecretToken12345';
    const encrypted = encryptSecret(token, hexKey);

    expect(encrypted).not.toContain(token);
    expect(encrypted.split(':')).toHaveLength(3);
    expect(decryptSecret(encrypted, hexKey)).toBe(token);
  });

  it('encrypts and decrypts secrets round-trip using a passphrase', () => {
    const token = 'gho_anotherTokenValue';
    const encrypted = encryptSecret(token, 'custom-dev-passphrase-for-issuepilot');

    expect(decryptSecret(encrypted, 'custom-dev-passphrase-for-issuepilot')).toBe(token);
  });

  it('fails decryption with the wrong key or malformed payload', () => {
    const encrypted = encryptSecret('secret-token', hexKey);
    const wrongKey = 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';

    expect(() => decryptSecret(encrypted, wrongKey)).toThrow();
    expect(() => decryptSecret('malformed-payload', hexKey)).toThrow();
  });
});
