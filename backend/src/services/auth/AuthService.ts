import type { PrismaClient } from '../../../generated/prisma/client.js';
import type { LoginInput, RegisterInput } from '../../schemas/authValidation.js';
import { AuthError } from './AuthError.js';
import type { PasswordService } from './PasswordService.js';
import type { SessionService } from './SessionService.js';

export interface AuthUserDTO {
	id: string;
	name: string;
	email: string;
	avatar: string | null;
}

export interface AuthSessionResult {
	user: AuthUserDTO;
	sessionToken: string;
}

type UserRecord = {
	id: string;
	name: string;
	email: string;
	avatar_url: string | null;
};

export class AuthService {
	constructor(
		private readonly prisma: PrismaClient,
		private readonly passwordService: PasswordService,
		private readonly sessionService: SessionService,
	) {}

	private toPublicUser(user: UserRecord): AuthUserDTO {
		return {
			id: user.id,
			name: user.name,
			email: user.email,
			avatar: user.avatar_url ?? null,
		};
	}

	private async createUserSession(user: UserRecord): Promise<AuthSessionResult> {
		const sessionToken = await this.sessionService.createSession(user.id);
		return {
			user: this.toPublicUser(user),
			sessionToken,
		};
	}

	async register(input: RegisterInput): Promise<AuthSessionResult> {
		const email = input.email.trim().toLowerCase();
		const existing = await this.prisma.user.findUnique({ where: { email } });
		if (existing) {
			throw new AuthError(409, 'Este e-mail já está cadastrado');
		}

		const passwordHash = await this.passwordService.hash(input.password);
		try {
			const user = await this.prisma.user.create({
				data: {
					name: input.name.trim(),
					email,
					password_hash: passwordHash,
				},
			});

			return this.createUserSession(user);
		} catch (error) {
			if (
				typeof error === 'object' &&
				error !== null &&
				'code' in error &&
				(error as { code?: unknown }).code === 'P2002'
			) {
				throw new AuthError(409, 'Este e-mail já está cadastrado');
			}
			throw error;
		}
	}

	async login(input: LoginInput): Promise<AuthSessionResult> {
		const email = input.email.trim().toLowerCase();
		const user = await this.prisma.user.findUnique({ where: { email } });
		if (!user) {
			throw new AuthError(404, 'Nenhuma conta encontrada com este e-mail');
		}

		const valid = await this.passwordService.verify(user.password_hash, input.password);
		if (!valid) {
			throw new AuthError(401, 'Senha incorreta');
		}

		return this.createUserSession(user);
	}

	async logout(rawSessionToken?: string): Promise<void> {
		await this.sessionService.deleteSession(rawSessionToken);
	}
}
