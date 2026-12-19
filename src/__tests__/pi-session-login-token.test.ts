/**
 * The login's Pi answer gives the session its token (Tec-core-backend #589).
 *
 * loginWithPi marks the session authenticated so the first Pay tap skips a
 * second handshake. If that mark carried no token, the approve would go out
 * without pi_access_token and the payment service would refuse it under enforce.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const authenticate = vi.fn();
vi.mock('../lib/pi/PiRuntime', () => ({
  PiRuntime: {
    isAvailable:  () => true,
    authenticate: (...a: unknown[]) => authenticate(...a),
  },
}));

const load = async () => (await import('../lib/pi/pi-session')).piSession;
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  vi.resetModules();
  authenticate.mockReset();
  delete (window as { __TEC_PI_FOREIGN_SESSION?: boolean }).__TEC_PI_FOREIGN_SESSION;
});

describe('piSession.markAuthenticated(loginAnswer)', () => {
  it('keeps the login token, so the Pay tap needs no handshake and still has a token', async () => {
    const s = await load();
    s.markAuthenticated({ accessToken: 'login-token', user: { username: 'pioneer' } });
    expect(s.accessToken).toBe('login-token');
    expect(s.username).toBe('pioneer');
    expect(await s.ensureAuth()).toBe(true);
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('with no usable token marks nothing, so the Pay tap runs its own handshake', async () => {
    authenticate.mockResolvedValueOnce({ accessToken: 'tap-token' });
    const s = await load();
    s.markAuthenticated({});
    expect(s.isAuthenticated).toBe(false);
    expect(await s.ensureAuth()).toBe(true);
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(s.accessToken).toBe('tap-token');
  });

  it('a warm-up that settles after the login does not overwrite the login token', async () => {
    let settle!: (v: unknown) => void;
    authenticate.mockReturnValueOnce(new Promise((r) => { settle = r; }));
    const s = await load();
    s.warm();
    s.markAuthenticated({ accessToken: 'login-token' });
    settle({ accessToken: 'warm-up-token' });
    await tick();
    expect(s.accessToken).toBe('login-token');
  });
});
