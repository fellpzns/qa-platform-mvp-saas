import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const passwords = new PasswordService();

  it('hashes with argon2id and verifies only the right password', async () => {
    const hash = await passwords.hash('Password123!');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await passwords.verify(hash, 'Password123!')).toBe(true);
    expect(await passwords.verify(hash, 'wrong-password')).toBe(false);
    expect(await passwords.verify('not-a-hash', 'Password123!')).toBe(false);
  });
});
