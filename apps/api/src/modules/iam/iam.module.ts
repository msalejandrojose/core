import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, type JwtModuleOptions } from '@nestjs/jwt';

// ===== Auth =====
import { GetCurrentUserUseCase } from './application/use-cases/get-current-user.use-case';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { LoginWithGoogleUseCase } from './application/use-cases/login-with-google.use-case';
import { LoginWithAppleUseCase } from './application/use-cases/login-with-apple.use-case';
import { APPLE_TOKEN_VERIFIER } from './application/ports/apple-token-verifier.port';
import { AppleTokenVerifier } from './infrastructure/social/apple-token-verifier';
import { LoginWithFacebookUseCase } from './application/use-cases/login-with-facebook.use-case';
import { LoginWithPlayGamesUseCase } from './application/use-cases/login-with-play-games.use-case';
import { LoginWithGameCenterUseCase } from './application/use-cases/login-with-game-center.use-case';
import { ResolveSocialUserUseCase } from './application/use-cases/resolve-social-user.use-case';
import { RegisterUserUseCase } from './application/use-cases/register-user.use-case';
import { SendVerificationEmailUseCase } from './application/use-cases/send-verification-email.use-case';
import { VerifyEmailUseCase } from './application/use-cases/verify-email.use-case';
import { RequestPasswordResetUseCase } from './application/use-cases/request-password-reset.use-case';
import { MagicLinkUseCase } from './application/use-cases/magic-link.use-case';
import { ResetPasswordUseCase } from './application/use-cases/reset-password.use-case';
import { ChangePasswordUseCase } from './application/use-cases/change-password.use-case';
import { StartGoogleAuthSessionUseCase } from './application/use-cases/start-google-auth-session.use-case';
import { CompleteGoogleAuthSessionUseCase } from './application/use-cases/complete-google-auth-session.use-case';
import { GetGoogleAuthSessionUseCase } from './application/use-cases/get-google-auth-session.use-case';
// ===== OAuth 2.1 (conectores externos, p. ej. MCP) =====
import {
  DecideAuthorizationUseCase,
  IssueOAuthTokenUseCase,
  ManageOAuthConnectionsUseCase,
  RegisterOAuthClientUseCase,
  ValidateAuthorizeRequestUseCase,
  VerifyOAuthAccessTokenUseCase,
} from './application/use-cases/oauth.use-cases';
import { OAUTH_REPOSITORY } from './application/ports/oauth-repository.port';
import { PrismaOAuthRepository } from './infrastructure/persistence/prisma-oauth.repository';
import { OAuthController } from './infrastructure/http/oauth.controller';
// ===== Users CRUD =====
import { CreateUserUseCase } from './application/use-cases/create-user.use-case';
import { DeactivateUserUseCase } from './application/use-cases/deactivate-user.use-case';
import { GetUserUseCase } from './application/use-cases/get-user.use-case';
import { ListUsersUseCase } from './application/use-cases/list-users.use-case';
import { UpdateUserUseCase } from './application/use-cases/update-user.use-case';
// ===== Roles =====
import { AssignRoleToUserUseCase } from './application/use-cases/assign-role-to-user.use-case';
import { CreateRoleUseCase } from './application/use-cases/create-role.use-case';
import { DeleteRoleUseCase } from './application/use-cases/delete-role.use-case';
import { GetRoleUseCase } from './application/use-cases/get-role.use-case';
import { ListRolesUseCase } from './application/use-cases/list-roles.use-case';
import { ListUserRolesUseCase } from './application/use-cases/list-user-roles.use-case';
import { UnassignRoleFromUserUseCase } from './application/use-cases/unassign-role-from-user.use-case';
import { UpdateRoleUseCase } from './application/use-cases/update-role.use-case';
// ===== API sections =====
import { CreateApiSectionUseCase } from './application/use-cases/create-api-section.use-case';
import { DeleteApiSectionUseCase } from './application/use-cases/delete-api-section.use-case';
import { GetApiSectionUseCase } from './application/use-cases/get-api-section.use-case';
import { ListApiSectionsUseCase } from './application/use-cases/list-api-sections.use-case';
import { UpdateApiSectionUseCase } from './application/use-cases/update-api-section.use-case';
// ===== Permissions =====
import { GrantRolePermissionUseCase } from './application/use-cases/grant-role-permission.use-case';
import { GrantUserPermissionUseCase } from './application/use-cases/grant-user-permission.use-case';
import { ListRolePermissionsUseCase } from './application/use-cases/list-role-permissions.use-case';
import { ListUserPermissionsUseCase } from './application/use-cases/list-user-permissions.use-case';
import { ResolvePermissionUseCase } from './application/use-cases/resolve-permission.use-case';
import { RevokeRolePermissionUseCase } from './application/use-cases/revoke-role-permission.use-case';
import { RevokeUserPermissionUseCase } from './application/use-cases/revoke-user-permission.use-case';
import { SavePermissionsUseCase } from './application/use-cases/save-permissions.use-case';

// ===== Ports =====
import { API_SECTION_REPOSITORY } from './application/ports/api-section-repository.port';
import { PASSWORD_HASHER } from './application/ports/password-hasher.port';
import { PERMISSION_REPOSITORY } from './application/ports/permission-repository.port';
import { ROLE_REPOSITORY } from './application/ports/role-repository.port';
import { TOKEN_ISSUER } from './application/ports/token-issuer.port';
import { USER_REPOSITORY } from './application/ports/user-repository.port';
import { GOOGLE_TOKEN_VERIFIER } from './application/ports/google-token-verifier.port';
import { FACEBOOK_TOKEN_VERIFIER } from './application/ports/facebook-token-verifier.port';
import { GOOGLE_AUTH_CODE_EXCHANGER } from './application/ports/google-auth-code-exchanger.port';
import { GOOGLE_AUTH_SESSION_REPOSITORY } from './application/ports/google-auth-session-repository.port';
import { PLAY_GAMES_AUTH_VERIFIER } from './application/ports/play-games-auth-verifier.port';
import { GAME_CENTER_IDENTITY_VERIFIER } from './application/ports/game-center-identity-verifier.port';

// ===== Adapters =====
import { Argon2PasswordHasher } from './infrastructure/crypto/argon2-password-hasher';
import { JwtTokenIssuer } from './infrastructure/crypto/jwt-token-issuer';
import { PrismaApiSectionRepository } from './infrastructure/persistence/prisma-api-section.repository';
import { PrismaPermissionRepository } from './infrastructure/persistence/prisma-permission.repository';
import { PrismaRoleRepository } from './infrastructure/persistence/prisma-role.repository';
import { PrismaUserRepository } from './infrastructure/persistence/prisma-user.repository';
import { GoogleTokenVerifier } from './infrastructure/social/google-token-verifier';
import { FacebookTokenVerifier } from './infrastructure/social/facebook-token-verifier';
import { GoogleAuthCodeExchanger } from './infrastructure/social/google-auth-code-exchanger';
import { PlayGamesAuthVerifier } from './infrastructure/social/play-games-auth-verifier';
import { GameCenterIdentityVerifier } from './infrastructure/social/game-center-identity-verifier';
import { PrismaGoogleAuthSessionRepository } from './infrastructure/persistence/prisma-google-auth-session.repository';

// ===== HTTP =====
import { ApiSectionsController } from './infrastructure/http/api-sections.controller';
import { AuthController } from './infrastructure/http/auth.controller';
import { RolePermissionsController } from './infrastructure/http/role-permissions.controller';
import { RolesController } from './infrastructure/http/roles.controller';
import { UserPermissionsController } from './infrastructure/http/user-permissions.controller';
import { UserRolesController } from './infrastructure/http/user-roles.controller';
import { UsersController } from './infrastructure/http/users.controller';
import { JwtAuthGuard } from './infrastructure/http/guards/jwt-auth.guard';
import { PermissionGuard } from './infrastructure/http/guards/permission.guard';

// ===== Mailer =====
import { MailerModule } from '../mailer/mailer.module';

import { AuthSessionsUseCase } from './application/use-cases/auth-sessions.use-case';
import { AUTH_SESSION_REPOSITORY } from './application/ports/auth-session-repository.port';
import { PrismaAuthSessionRepository } from './infrastructure/persistence/prisma-auth-session.repository';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): JwtModuleOptions => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: (config.get<string>('JWT_EXPIRES_IN') ?? '60m') as
            | `${number}${'s' | 'm' | 'h' | 'd' | 'w' | 'y'}`
            | number,
        },
      }),
    }),
    MailerModule,
  ],
  controllers: [
    AuthController,
    OAuthController,
    UsersController,
    RolesController,
    UserRolesController,
    ApiSectionsController,
    RolePermissionsController,
    UserPermissionsController,
  ],
  providers: [
    // Auth use cases
    RegisterUserUseCase,
    LoginUseCase,
    AuthSessionsUseCase,
    LoginWithGoogleUseCase,
    LoginWithAppleUseCase,
    LoginWithFacebookUseCase,
    LoginWithPlayGamesUseCase,
    LoginWithGameCenterUseCase,
    ResolveSocialUserUseCase,
    GetCurrentUserUseCase,
    SendVerificationEmailUseCase,
    VerifyEmailUseCase,
    RequestPasswordResetUseCase,
    MagicLinkUseCase,
    ResetPasswordUseCase,
    ChangePasswordUseCase,
    StartGoogleAuthSessionUseCase,
    CompleteGoogleAuthSessionUseCase,
    GetGoogleAuthSessionUseCase,

    // OAuth
    RegisterOAuthClientUseCase,
    ValidateAuthorizeRequestUseCase,
    DecideAuthorizationUseCase,
    IssueOAuthTokenUseCase,
    VerifyOAuthAccessTokenUseCase,
    ManageOAuthConnectionsUseCase,
    { provide: OAUTH_REPOSITORY, useClass: PrismaOAuthRepository },

    // Users use cases
    ListUsersUseCase,
    GetUserUseCase,
    CreateUserUseCase,
    UpdateUserUseCase,
    DeactivateUserUseCase,

    // Roles use cases
    ListRolesUseCase,
    GetRoleUseCase,
    CreateRoleUseCase,
    UpdateRoleUseCase,
    DeleteRoleUseCase,
    AssignRoleToUserUseCase,
    UnassignRoleFromUserUseCase,
    ListUserRolesUseCase,

    // API sections use cases
    ListApiSectionsUseCase,
    GetApiSectionUseCase,
    CreateApiSectionUseCase,
    UpdateApiSectionUseCase,
    DeleteApiSectionUseCase,

    // Permissions use cases
    GrantRolePermissionUseCase,
    RevokeRolePermissionUseCase,
    ListRolePermissionsUseCase,
    GrantUserPermissionUseCase,
    RevokeUserPermissionUseCase,
    ListUserPermissionsUseCase,
    SavePermissionsUseCase,
    ResolvePermissionUseCase,

    // Puertos → adapters
    { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
    { provide: ROLE_REPOSITORY, useClass: PrismaRoleRepository },
    { provide: API_SECTION_REPOSITORY, useClass: PrismaApiSectionRepository },
    { provide: PERMISSION_REPOSITORY, useClass: PrismaPermissionRepository },
    { provide: PASSWORD_HASHER, useClass: Argon2PasswordHasher },
    { provide: TOKEN_ISSUER, useClass: JwtTokenIssuer },
    {
      provide: AUTH_SESSION_REPOSITORY,
      useClass: PrismaAuthSessionRepository,
    },
    { provide: GOOGLE_TOKEN_VERIFIER, useClass: GoogleTokenVerifier },
    { provide: APPLE_TOKEN_VERIFIER, useClass: AppleTokenVerifier },
    { provide: FACEBOOK_TOKEN_VERIFIER, useClass: FacebookTokenVerifier },
    { provide: PLAY_GAMES_AUTH_VERIFIER, useClass: PlayGamesAuthVerifier },
    {
      provide: GAME_CENTER_IDENTITY_VERIFIER,
      useClass: GameCenterIdentityVerifier,
    },
    {
      provide: GOOGLE_AUTH_CODE_EXCHANGER,
      useClass: GoogleAuthCodeExchanger,
    },
    {
      provide: GOOGLE_AUTH_SESSION_REPOSITORY,
      useClass: PrismaGoogleAuthSessionRepository,
    },

    // Guards locales como singletons del container (los reusan los APP_GUARD
    // de abajo vía `useExisting` para no duplicar instancias).
    JwtAuthGuard,
    PermissionGuard,

    // Guards GLOBALES — se aplican a TODAS las rutas. JwtAuthGuard primero
    // (deja `req.user`), PermissionGuard después (chequea permisos si el
    // endpoint tiene `@RequiresPermission`). Opt-out: `@Public()`.
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    { provide: APP_GUARD, useExisting: PermissionGuard },
  ],
  exports: [
    JwtAuthGuard,
    PermissionGuard,
    ResolvePermissionUseCase,
    // Lo usan los servidores de recursos OAuth (p. ej. el servidor MCP de un proyecto).
    VerifyOAuthAccessTokenUseCase,
    TOKEN_ISSUER,
    ROLE_REPOSITORY,
    // Consumido por el resolver de target `users` de WorkflowsModule.
    USER_REPOSITORY,
    // Lo usan los módulos que invitan usuarios por email (p. ej. bodas).
    MagicLinkUseCase,
    // Cuentas propias de un módulo, aparte de `User` (p. ej. invitados de una boda).
    PASSWORD_HASHER,
  ],
})
export class IamModule {}
