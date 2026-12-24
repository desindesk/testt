import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Module,
  Post,
  Query,
  Req,
  Res,
  UseGuards
} from '@nestjs/common';
import { DomainError } from '@cwos/domain';
import { Request, Response } from 'express';
import {
  AcceptTermsRequest,
  AcceptTermsRequestSchema,
  ConfirmEmailChangeRequest,
  ConfirmEmailChangeSchema,
  EmailLoginRequest,
  EmailLoginRequestSchema,
  EmailSignupRequest,
  EmailSignupRequestSchema,
  EstablishSessionRequest,
  EstablishSessionRequestSchema,
  EvaluateDeepLinkRequest,
  EvaluateDeepLinkRequestSchema,
  ForgotPasswordRequest,
  ForgotPasswordRequestSchema,
  LinkAuthMethodRequest,
  LinkAuthMethodRequestSchema,
  PkceCallbackRequest,
  PkceCallbackRequestSchema,
  PkceStartRequest,
  PkceStartRequestSchema,
  ChangePasswordRequest,
  ChangePasswordRequestSchema,
  ReauthenticateRequest,
  ReauthenticateRequestSchema,
  RequestEmailChangeRequest,
  RequestEmailChangeSchema,
  ResendVerificationRequest,
  ResendVerificationRequestSchema,
  ResetPasswordRequest,
  ResetPasswordRequestSchema,
  RevokeSessionRequest,
  RevokeSessionRequestSchema,
  VerifyEmailRequest,
  VerifyEmailRequestSchema
} from '@cwos/api-contracts';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CWOS_SESSION_COOKIE_NAME,
  CurrentAuth,
  OptionalAuthContextGuard,
  OptionalCurrentAuth
} from '../../common/auth/auth-context.guard';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsModule } from '../audit-jobs/audit-jobs.module';
import { PolicyModule } from '../policy/policy.module';
import { AuthRateLimitService } from './auth-rate-limit.service';
import { AuthSessionEstablishmentResult, IdentityService } from './identity.service';

export * from './identity.service';
export * from './auth-rate-limit.service';

function applySessionCookie(res: Response, sessionToken: string): void {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    `${CWOS_SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${24 * 60 * 60}`
  ];
  if (isProd) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${CWOS_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

function callerRateKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]!.trim();
  }
  return req.ip || 'local';
}

@Controller('v1/auth')
export class IdentityController {
  constructor(private readonly identityService: IdentityService) {}

  @Get('entry-config')
  getEntryConfig() {
    return this.identityService.getEntryConfig();
  }

  @Post('pkce/start')
  @HttpCode(HttpStatus.OK)
  startPkce(@Req() req: Request, @Body(new ZodValidationPipe(PkceStartRequestSchema)) body: PkceStartRequest) {
    const origin =
      (typeof req.headers.origin === 'string' && req.headers.origin) ||
      process.env.WEB_ORIGIN?.split(',')[0] ||
      'http://localhost:5173';
    return this.identityService.startPkceAuth(body, `${origin}/auth/callback`);
  }

  @Post('pkce/callback')
  @HttpCode(HttpStatus.OK)
  async pkceCallback(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(PkceCallbackRequestSchema)) body: PkceCallbackRequest
  ): Promise<AuthSessionEstablishmentResult> {
    const established = await this.identityService.completePkceCallback(body);
    applySessionCookie(res, established.sessionToken);
    await this.identityService.labelSession(established.sessionToken, req.headers['user-agent']);
    return established;
  }

  @Post('session/establish')
  @HttpCode(HttpStatus.OK)
  async establishSession(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(EstablishSessionRequestSchema)) body: EstablishSessionRequest
  ): Promise<AuthSessionEstablishmentResult> {
    const established = await this.identityService.establishFromVerifiedToken(body);
    applySessionCookie(res, established.sessionToken);
    await this.identityService.labelSession(established.sessionToken, req.headers['user-agent']);
    return established;
  }

  @Post('signup/email')
  async signupEmail(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(EmailSignupRequestSchema)) body: EmailSignupRequest
  ): Promise<AuthSessionEstablishmentResult> {
    const established = await this.identityService.signupWithEmail(body, callerRateKey(req));
    applySessionCookie(res, established.sessionToken);
    await this.identityService.labelSession(established.sessionToken, req.headers['user-agent']);
    return established;
  }

  @Post('login/email')
  @HttpCode(HttpStatus.OK)
  async loginEmail(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(EmailLoginRequestSchema)) body: EmailLoginRequest
  ): Promise<AuthSessionEstablishmentResult> {
    const established = await this.identityService.loginWithEmail(body, callerRateKey(req));
    applySessionCookie(res, established.sessionToken);
    await this.identityService.labelSession(established.sessionToken, req.headers['user-agent']);
    return established;
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  verifyEmail(@Body(new ZodValidationPipe(VerifyEmailRequestSchema)) body: VerifyEmailRequest) {
    return this.identityService.verifyEmailToken(body);
  }

  @Post('resend-verification')
  @UseGuards(OptionalAuthContextGuard)
  @HttpCode(HttpStatus.OK)
  resendVerification(
    @Req() req: Request,
    @OptionalCurrentAuth() auth: AuthenticatedRequestContext | null,
    @Body(new ZodValidationPipe(ResendVerificationRequestSchema)) body: ResendVerificationRequest
  ) {
    return this.identityService.resendVerificationEmail(body, auth, callerRateKey(req));
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  forgotPassword(
    @Req() req: Request,
    @Body(new ZodValidationPipe(ForgotPasswordRequestSchema)) body: ForgotPasswordRequest
  ) {
    return this.identityService.forgotPassword(body, callerRateKey(req));
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body(new ZodValidationPipe(ResetPasswordRequestSchema)) body: ResetPasswordRequest) {
    return this.identityService.resetPassword(body);
  }

  @Get('session')
  @UseGuards(AuthContextGuard)
  getSession(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.identityService.getSessionInfo(auth);
  }

  @Get('bootstrap')
  @UseGuards(AuthContextGuard)
  getBootstrap(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('deepLink') deepLink?: string
  ) {
    return this.identityService.getBootstrapState(auth, deepLink);
  }

  @Post('accept-terms')
  @UseGuards(AuthContextGuard)
  @HttpCode(HttpStatus.OK)
  acceptTerms(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(AcceptTermsRequestSchema)) body: AcceptTermsRequest
  ) {
    return this.identityService.acceptTerms(auth, body);
  }

  @Post('reauthenticate')
  @UseGuards(AuthContextGuard)
  @HttpCode(HttpStatus.OK)
  reauthenticate(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(ReauthenticateRequestSchema)) body: ReauthenticateRequest
  ) {
    return this.identityService.reauthenticate(auth, body);
  }

  /** Lets an app ask for confirmation before it sends the person to a provider, instead of after they return. */
  @Get('reauthenticate')
  @UseGuards(AuthContextGuard)
  requireReauthentication(@CurrentAuth() auth: AuthenticatedRequestContext) {
    if (!auth.recentlyReauthenticated) throw new DomainError('REAUTH_REQUIRED', 'Confirm it is you to continue');
    return { reauthenticated: true as const };
  }

  @Post('change-password')
  @UseGuards(AuthContextGuard)
  @HttpCode(HttpStatus.OK)
  changePassword(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(ChangePasswordRequestSchema)) body: ChangePasswordRequest
  ) {
    return this.identityService.changePassword(auth, body);
  }

  @Post('link-method')
  @UseGuards(AuthContextGuard)
  linkMethod(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(LinkAuthMethodRequestSchema)) body: LinkAuthMethodRequest
  ) {
    return this.identityService.linkAuthMethod(auth, body);
  }

  @Post('change-email')
  @UseGuards(AuthContextGuard)
  @HttpCode(HttpStatus.OK)
  requestEmailChange(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(RequestEmailChangeSchema)) body: RequestEmailChangeRequest
  ) {
    return this.identityService.requestEmailChange(auth, body);
  }

  @Post('change-email/confirm')
  @UseGuards(AuthContextGuard)
  @HttpCode(HttpStatus.OK)
  confirmEmailChange(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(ConfirmEmailChangeSchema)) body: ConfirmEmailChangeRequest
  ) {
    return this.identityService.confirmEmailChange(auth, body);
  }

  @Post('revoke-session')
  @UseGuards(AuthContextGuard)
  @HttpCode(HttpStatus.OK)
  revokeSession(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(RevokeSessionRequestSchema)) body: RevokeSessionRequest
  ) {
    return this.identityService.revokeSession(auth, body);
  }

  @Post('sign-out')
  @UseGuards(OptionalAuthContextGuard)
  @HttpCode(HttpStatus.OK)
  async signOut(
    @Res({ passthrough: true }) res: Response,
    @OptionalCurrentAuth() auth: AuthenticatedRequestContext | null
  ) {
    clearSessionCookie(res);
    if (auth) {
      await this.identityService.revokeSession(auth, {});
    }
    return { signedOut: true as const };
  }
}

@Controller('v1/navigation')
@UseGuards(AuthContextGuard)
export class NavigationController {
  constructor(private readonly identityService: IdentityService) {}

  @Post('evaluate-deep-link')
  @HttpCode(HttpStatus.OK)
  evaluateDeepLink(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(EvaluateDeepLinkRequestSchema)) body: EvaluateDeepLinkRequest
  ) {
    return this.identityService.evaluateDeepLink(auth, body.path);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule],
  controllers: [IdentityController, NavigationController],
  providers: [IdentityService, AuthRateLimitService],
  exports: [IdentityService, AuthRateLimitService]
})
export class IdentityModule {}
