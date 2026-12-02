import type { ExecutionContext } from '@nestjs/common';
import { UnauthorizedException } from '@nestjs/common';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { OwnerGuard, type AuthenticatedRequest } from './owner.guard';

function makeContext(headers: Record<string, string | undefined>): {
	ctx: ExecutionContext;
	req: AuthenticatedRequest;
} {
	const req = { headers } as unknown as AuthenticatedRequest;
	const ctx = {
		switchToHttp: () => ({
			getRequest: () => req,
		}),
	} as unknown as ExecutionContext;
	return { ctx, req };
}

describe('OwnerGuard', () => {
	let privateKey: CryptoKey;
	let publicJwk: Record<string, unknown>;
	const issuer = 'https://ep-test.neonauth.us-east-2.aws.neon.tech';
	const baseUrl = `${issuer}/neondb/auth`;

	beforeAll(async () => {
		const pair = await generateKeyPair('EdDSA');
		privateKey = pair.privateKey;
		publicJwk = await exportJWK(pair.publicKey);
		publicJwk.kid = 'test-key-1';
		publicJwk.alg = 'EdDSA';
	});

	function createTestGuard() {
		return new OwnerGuard({
			baseUrl,
			jwksResolver: async () => publicJwk,
		});
	}

	async function signToken(
		sub: string | undefined,
		options?: { issuer?: string; expiresIn?: string },
	) {
		const builder = new SignJWT(sub ? { email: `${sub}@example.com` } : {})
			.setProtectedHeader({ alg: 'EdDSA', kid: 'test-key-1' })
			.setIssuedAt()
			.setIssuer(options?.issuer ?? issuer)
			.setExpirationTime(options?.expiresIn ?? '15m');
		if (sub !== undefined) {
			builder.setSubject(sub);
		}
		return builder.sign(privateKey);
	}

	it('accepts a valid Neon Auth JWT and sets gambitUserId to sub', async () => {
		const guard = createTestGuard();
		const token = await signToken('user-123');
		const { ctx, req } = makeContext({ authorization: `Bearer ${token}` });

		await expect(guard.canActivate(ctx)).resolves.toBe(true);
		expect(req.gambitUserId).toBe('user-123');
	});

	it('isolates different users by their JWT sub', async () => {
		const guard = createTestGuard();
		const tokenA = await signToken('user-alice');
		const tokenB = await signToken('user-bob');

		const reqA = makeContext({ authorization: `Bearer ${tokenA}` });
		const reqB = makeContext({ authorization: `Bearer ${tokenB}` });

		await guard.canActivate(reqA.ctx);
		await guard.canActivate(reqB.ctx);

		expect(reqA.req.gambitUserId).toBe('user-alice');
		expect(reqB.req.gambitUserId).toBe('user-bob');
	});

	it('rejects missing Authorization header and ignores x-gambit-user spoofing', async () => {
		const guard = createTestGuard();
		const { ctx } = makeContext({ 'x-gambit-user': 'spoofed-user' });

		await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
	});

	it('rejects malformed Authorization header', async () => {
		const guard = createTestGuard();
		const { ctx } = makeContext({ authorization: 'Basic abc123' });

		await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
	});

	it('rejects expired JWT', async () => {
		const guard = createTestGuard();
		const token = await signToken('user-123', { expiresIn: '-10s' });
		const { ctx } = makeContext({ authorization: `Bearer ${token}` });

		await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
	});

	it('rejects JWT with wrong issuer', async () => {
		const guard = createTestGuard();
		const token = await signToken('user-123', { issuer: 'https://evil.example.com' });
		const { ctx } = makeContext({ authorization: `Bearer ${token}` });

		await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
	});

	it('rejects JWT without sub claim', async () => {
		const guard = createTestGuard();
		const token = await signToken(undefined);
		const { ctx } = makeContext({ authorization: `Bearer ${token}` });

		await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
	});

	it('fails closed when NEON_AUTH_BASE_URL and NEON_AUTH_JWKS_URL are unset', async () => {
		const prevBase = process.env.NEON_AUTH_BASE_URL;
		const prevJwks = process.env.NEON_AUTH_JWKS_URL;
		delete process.env.NEON_AUTH_BASE_URL;
		delete process.env.NEON_AUTH_JWKS_URL;
		try {
			const guard = new OwnerGuard();
			const token = await signToken('user-123');
			const { ctx } = makeContext({ authorization: `Bearer ${token}` });
			await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
		} finally {
			if (prevBase !== undefined) process.env.NEON_AUTH_BASE_URL = prevBase;
			if (prevJwks !== undefined) process.env.NEON_AUTH_JWKS_URL = prevJwks;
		}
	});
});
