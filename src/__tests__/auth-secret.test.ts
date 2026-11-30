import jwt from 'jsonwebtoken';
import { verifyAuth } from '@/lib/utils/auth-helpers';
import { verifyToken } from '@/lib/middleware-helpers';

const originalJwtSecret = process.env.JWT_SECRET;
const validSecret = 'a-test-secret-that-is-at-least-32-characters';

afterEach(() => {
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

describe('JWT verification secret configuration', () => {
  it('rejects tokens when the secret is not configured', async () => {
    delete process.env.JWT_SECRET;

    const token = jwt.sign({ sub: 'user-1' }, 'your-secret-key');

    await expect(verifyAuth(token)).resolves.toBeNull();
    expect(verifyToken(token)).toBeNull();
  });

  it('rejects a configured secret shorter than 32 characters', async () => {
    process.env.JWT_SECRET = 'short-secret';

    const token = jwt.sign({ sub: 'user-1' }, 'short-secret');

    await expect(verifyAuth(token)).resolves.toBeNull();
    expect(verifyToken(token)).toBeNull();
  });

  it('accepts a token signed with the configured secret', async () => {
    process.env.JWT_SECRET = validSecret;
    const token = jwt.sign({
      sub: 'user-1',
      userId: 'user-1',
      email: 'user@example.test',
      role: 'CLIENT',
    }, validSecret, { algorithm: 'HS256', expiresIn: '1h' });

    await expect(verifyAuth(token)).resolves.toMatchObject({ sub: 'mock-user-uuid' });
    expect(verifyToken(token)).toMatchObject({ userId: 'user-1' });
  });
});
