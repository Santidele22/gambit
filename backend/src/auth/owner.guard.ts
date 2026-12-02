import {
	CanActivate,
	ExecutionContext,
	Injectable,
	UnauthorizedException,
	createParamDecorator,
} from '@nestjs/common';
import type { Request } from 'express';

export interface AuthenticatedRequest extends Request {
	gambitUserId?: string;
}

@Injectable()
export class OwnerGuard implements CanActivate {
	canActivate(context: ExecutionContext): boolean {
		const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
		const headerUser = req.headers['x-gambit-user'];
		const userId = typeof headerUser === 'string' ? headerUser.trim() : '';

		if (!userId) {
			throw new UnauthorizedException('Authentication required');
		}
		req.gambitUserId = userId;
		return true;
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
