export type DomainErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'REAUTH_REQUIRED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PRECONDITION_FAILED'
  | 'VALIDATION_ERROR'
  | 'RESTRICTED_READ_ONLY'
  | 'ORG_PENDING_DELETION'
  | 'OFFLINE_LEASE_EXPIRED'
  | 'CLOCK_ROLLBACK_REAUTH_REQUIRED'
  | 'ACTIVATION_GENERATION_MISMATCH'
  | 'STORAGE_PERMISSION_DENIED'
  | 'CROSS_ORG_ISOLATION_VIOLATION'
  | 'DUPLICATE_OP_TAMPERED'
  | 'PRIMARY_OWNER_REQUIRED'
  | 'SINGLE_ACTIVE_ORG_LIMIT'
  | 'EMAIL_COLLISION_REQUIRES_EXPLICIT_LINK'
  | 'CURSOR_REBOOTSTRAP_REQUIRED'
  | 'UNCERTAIN_FILE_IDENTITY'
  | 'RATE_LIMITED'
  | 'TERMS_REQUIRED';

export class DomainError extends Error {
  public readonly code: DomainErrorCode;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: DomainErrorCode,
    message: string,
    options?: {
      statusCode?: number;
      retryable?: boolean;
      details?: Record<string, unknown>;
    }
  ) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.statusCode = options?.statusCode ?? defaultStatusCodeForError(code);
    this.retryable = options?.retryable ?? false;
    this.details = options?.details;
  }
}

export function defaultStatusCodeForError(code: DomainErrorCode): number {
  switch (code) {
    case 'UNAUTHENTICATED':
    case 'REAUTH_REQUIRED':
    case 'OFFLINE_LEASE_EXPIRED':
    case 'CLOCK_ROLLBACK_REAUTH_REQUIRED':
      return 401;
    case 'FORBIDDEN':
    case 'RESTRICTED_READ_ONLY':
    case 'ORG_PENDING_DELETION':
    case 'ACTIVATION_GENERATION_MISMATCH':
    case 'STORAGE_PERMISSION_DENIED':
    case 'CROSS_ORG_ISOLATION_VIOLATION':
    case 'PRIMARY_OWNER_REQUIRED':
    case 'TERMS_REQUIRED':
      return 403;
    case 'NOT_FOUND':
      return 404;
    case 'CONFLICT':
    case 'DUPLICATE_OP_TAMPERED':
    case 'EMAIL_COLLISION_REQUIRES_EXPLICIT_LINK':
    case 'SINGLE_ACTIVE_ORG_LIMIT':
      return 409;
    case 'PRECONDITION_FAILED':
    case 'CURSOR_REBOOTSTRAP_REQUIRED':
    case 'UNCERTAIN_FILE_IDENTITY':
      return 412;
    case 'VALIDATION_ERROR':
      return 422;
    case 'RATE_LIMITED':
      return 429;
  }
}
