import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions } from 'express';
import type { PrismaClient } from '../../../generated/prisma/client.js';
import { env } from '../../config/env.js';
import type { AuthUserDTO } from './AuthService.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SessionServiceConfig {
	nodeEnv?: string;
	sessionExpiresDays?: number;
}

export interface ValidatedSession {
	user: AuthUserDTO;
	renewed: boolean;
}

/**
 * Manages opaque stateful session tokens, cookie attributes, and PostgreSQL persistence
 * with sliding-window expiration.
 */
export class SessionService {
	private readonly isProd: boolean;
	private readonly sessionTtlMs: number;
	private readonly renewalThresholdMs: number;

	constructor(
		private readonly prisma: PrismaClient,
		config?: SessionServiceConfig,
	) {
		this.isProd = (config?.nodeEnv ?? env.NODE_ENV) === 'production';
		const days = config?.sessionExpiresDays ?? env.SESSION_EXPIRES_DAYS;
		this.sessionTtlMs = days * DAY_MS;
		this.renewalThresholdMs = this.sessionTtlMs / 2;
	}

	public generateToken(): string {
		return randomBytes(32).toString('base64url');
	}

	public hashToken(rawToken: string): string {
		return createHash('sha256').update(rawToken).digest('hex');
	}

	public getCookieName(): string {
		return this.isProd ? '__Host-session' : 'session';
	}

	public getClearCookieOptions(): CookieOptions {
		return {
			httpOnly: true,
			sameSite: 'lax',
			secure: this.isProd,
			path: '/',
		};
	}

	public getCookieOptions(): CookieOptions {
		return {
			...this.getClearCookieOptions(),
			maxAge: this.sessionTtlMs,
		};
	}

	public async createSession(userId: string): Promise<string> {
		const rawToken = this.generateToken();
		const tokenHash = this.hashToken(rawToken);
		const expiresAt = new Date(Date.now() + this.sessionTtlMs);

		await this.prisma.session.create({
			data: {
				user_id: userId,
				token_hash: tokenHash,
				expires_at: expiresAt,
			},
		});

		return rawToken;
	}

	public async validateAndRefresh(rawToken: string): Promise<ValidatedSession | null> {
		const tokenHash = this.hashToken(rawToken);
		const session = await this.prisma.session.findUnique({
			where: { token_hash: tokenHash },
			select: {
				id: true,
				expires_at: true,
				user: {
					select: {
						id: true,
						name: true,
						email: true,
						avatar_url: true,
					},
				},
			},
		});

		if (!session) {
			return null;
		}

		const nowMs = Date.now();
		const remainingMs = session.expires_at.getTime() - nowMs;
		if (remainingMs <= 0) {
			return null;
		}

		let renewed = false;
		if (remainingMs < this.renewalThresholdMs) {
			await this.prisma.session.update({
				where: { id: session.id },
				data: { expires_at: new Date(nowMs + this.sessionTtlMs) },
			});
			renewed = true;
		}

		return {
			user: {
				id: session.user.id,
				name: session.user.name,
				email: session.user.email,
				avatar: session.user.avatar_url ?? null,
			},
			renewed,
		};
	}

	public async deleteSession(rawToken?: string): Promise<void> {
		if (!rawToken) return;
		await this.prisma.session.deleteMany({
			where: { token_hash: this.hashToken(rawToken) },
		});
	}

	public async purgeExpiredSessions(): Promise<number> {
		const result = await this.prisma.session.deleteMany({
			where: { expires_at: { lte: new Date() } },
		});
		return result.count;
	}
}
