import * as oidc from 'openid-client';
import type { Identity, IdentityProvider } from './auth.ts';

interface Options {
  /** Garmr's OIDC issuer, e.g. https://auth.rabb.com.br/oidc */
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** The address browsers use for Physcal; the callback is registered in Garmr as `<publicUrl>/auth/callback`. */
  publicUrl: string;
}

/** Talks to Garmr: authorization code flow with PKCE, as a confidential client (Garmr registers `client_secret_basic`). */
export function createGarmr({ issuer, clientId, clientSecret, publicUrl }: Options): IdentityProvider {
  const redirectUri = new URL('/auth/callback', publicUrl).href;
  let discovered: Promise<oidc.Configuration> | undefined;

  // Discovered on first use, not at startup, so Physcal still boots while Garmr is briefly down.
  const config = () =>
    (discovered ??= oidc
      .discovery(new URL(issuer), clientId, undefined, oidc.ClientSecretBasic(clientSecret), {
        execute: issuer.startsWith('http://') ? [oidc.allowInsecureRequests] : [], // plain http only for a local Garmr
      })
      .catch((err) => {
        discovered = undefined; // retry on the next sign-in
        throw err;
      }));

  return {
    logoutUrl: new URL('/logout', issuer).href,

    async authorizationUrl({ state, nonce, codeVerifier }) {
      return oidc.buildAuthorizationUrl(await config(), {
        redirect_uri: redirectUri,
        scope: 'openid email profile',
        code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
        code_challenge_method: 'S256',
        state,
        nonce,
      });
    },

    async identify(callbackUrl, { state, nonce, codeVerifier }) {
      const tokens = await oidc.authorizationCodeGrant(await config(), callbackUrl, {
        pkceCodeVerifier: codeVerifier,
        expectedState: state,
        expectedNonce: nonce,
        idTokenExpected: true,
      });
      const { sub, email, name } = (tokens.claims() ?? {}) as Record<string, unknown>;
      if (typeof sub !== 'string' || !sub || typeof email !== 'string' || !email) {
        throw new Error('Garmr ID token is missing sub or email');
      }
      return { sub, email, name: typeof name === 'string' && name ? name : email } satisfies Identity;
    },
  };
}
