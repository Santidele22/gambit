import {
	CanActivate,
	ExecutionContext,
	Injectable,
	Optional,
	UnauthorizedException,
	createParamDecorator,
} from '@nestjs/common';
import type { Request } from 'express';
import {
	createLocalJWKSet,
	createRemoteJWKSet,
	jwtVerify,
	type JWK,
	type JWTVerifyGetKey,
} from 'jose';

export interface AuthenticatedRequest extends Request {
	gambitUserId?: string;
}

export interface OwnerGuardOptions {
	baseUrl?: string;
	jwksUrl?: string;
	jwksResolver?: () => Promise<JWK>;
}

function resolveAuthConfig(options?: OwnerGuardOptions): {
	jwksUrl: string | null;
	issuers: string[];
} {
	const rawBase = (options?.baseUrl ?? process.env.NEON_AUTH_BASE_URL ?? '').trim().replace(/\/+$/, '');
	const rawJwks = (options?.jwksUrl ?? process.env.NEON_AUTH_JWKS_URL ?? '').trim();
	const jwksUrl = rawJwks || (rawBase ? `${rawBase}/.well-known/jwks.json` : null);

	const issuers: string[] = [];
	if (rawBase) {
		try {
			issuers.push(new URL(rawBase).origin);
		} catch {
			// Ignore invalid baseUrl; jwtVerify will reject if issuers are empty.
		}
		if (!issuers.includes(rawBase)) {
			issuers.push(rawBase);
		}
	} else if (jwksUrl) {
		try {
			issuers.push(new URL(jwksUrl).origin);
		} catch {
			// Ignore invalid jwksUrl.
		}
	}

	return { jwksUrl, issuers };
}

function extractBearerToken(authorization: string | string[] | undefined): string | null {
	if (typeof authorization !== 'string') return null;
	const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
	return match?.[1]?.trim() || null;
}

@Injectable()
export class OwnerGuard implements CanActivate {
	private cachedKeySet: JWTVerifyGetKey | null = null;
	private cachedJwksUrl: string | null = null;

	constructor(@Optional() private readonly options?: OwnerGuardOptions) {}

	private async getKeySet(jwksUrl: string | null): Promise<JWTVerifyGetKey | null> {
		if (this.options?.jwksResolver) {
			if (!this.cachedKeySet) {
				const jwk = await this.options.jwksResolver();
				this.cachedKeySet = createLocalJWKSet({ keys: [jwk] });
			}
			return this.cachedKeySet;
		}
		if (!jwksUrl) return null;
		if (!this.cachedKeySet || this.cachedJwksUrl !== jwksUrl) {
			this.cachedJwksUrl = jwksUrl;
			this.cachedKeySet = createRemoteJWKSet(new URL(jwksUrl));
		}
		return this.cachedKeySet;
	}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
		const token = extractBearerToken(req.headers.authorization);
		if (!token) {
			throw new UnauthorizedException('Authentication required');
		}

		const { jwksUrl, issuers } = resolveAuthConfig(this.options);
		if (issuers.length === 0) {
			throw new UnauthorizedException('Authentication is not configured');
		}

		try {
			const keySet = await this.getKeySet(jwksUrl);
			if (!keySet) {
				throw new UnauthorizedException('Authentication is not configured');
			}
			const { payload } = await jwtVerify(token, keySet, {
				issuer: issuers,
				requiredClaims: ['exp'],
			});
			const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
			if (!sub) {
				throw new UnauthorizedException('Invalid token subject');
			}
			req.gambitUserId = sub;
			return true;
		} catch (err) {
			if (err instanceof UnauthorizedException) throw err;
			throw new UnauthorizedException('Invalid or expired token');
		}
	}
}

export const OwnerId = createParamDecorator(
	(_data: unknown, ctx: ExecutionContext): string => {
		const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
		if (!req.gambitUserId) {
			throw new UnauthorizedException('Authentication required');
		}
		return req.gambitUserId;
	},
);
