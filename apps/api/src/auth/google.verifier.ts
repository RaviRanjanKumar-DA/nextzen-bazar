import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { ENV, type Env } from '../config/env';

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

/**
 * Verifies a Google ID token (from Google Sign-In on web/app).
 * With no GOOGLE_CLIENT_ID outside production, accepts mock tokens "mock:<email>:<name>" for local testing.
 */
@Injectable()
export class GoogleVerifier {
  private readonly client: OAuth2Client | null;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.client = env.GOOGLE_CLIENT_ID ? new OAuth2Client(env.GOOGLE_CLIENT_ID) : null;
  }

  async verify(idToken: string): Promise<GoogleProfile> {
    if (!this.client) {
      if (this.env.NODE_ENV === 'production')
        throw new UnauthorizedException('Google login is not configured');
      const m = /^mock:([^:]+@[^:]+):?(.*)$/.exec(idToken);
      if (!m) throw new UnauthorizedException('Invalid Google token');
      const email = m[1]!.toLowerCase();
      return { sub: `mock-${email}`, email, emailVerified: true, name: m[2] || null };
    }
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.env.GOOGLE_CLIENT_ID,
      });
      const p = ticket.getPayload();
      if (!p?.sub || !p.email) throw new Error('missing claims');
      return {
        sub: p.sub,
        email: p.email.toLowerCase(),
        emailVerified: !!p.email_verified,
        name: p.name ?? null,
      };
    } catch {
      throw new UnauthorizedException('Invalid Google token');
    }
  }
}
