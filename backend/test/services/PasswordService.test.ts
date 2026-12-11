import { describe, expect, it } from '@jest/globals';
import { PasswordService } from '../../src/services/auth/PasswordService.js';

describe('PasswordService', () => {
  it('hashes with argon2id and verifies matching password', async () => {
    const svc = new PasswordService();
    const hash = await svc.hash('SenhaForte123!');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    await expect(svc.verify(hash, 'SenhaForte123!')).resolves.toBe(true);
    await expect(svc.verify(hash, 'SenhaErrada!')).resolves.toBe(false);
  });

  it('returns false for malformed hashes', async () => {
    const svc = new PasswordService();
    await expect(svc.verify('not-a-valid-argon2-hash', 'SenhaTeste1!')).resolves.toBe(false);
  });
});
