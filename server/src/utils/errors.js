export class AppError extends Error {
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', details = [] } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'The request payload is invalid.', details = []) {
    super(message, { statusCode: 400, code: 'VALIDATION_ERROR', details });
  }
}

export class AuthenticationError extends AppError {
  constructor(message = 'Authentication required.', code = 'UNAUTHENTICATED') {
    super(message, { statusCode: 401, code });
  }
}

export class AuthorizationError extends AppError {
  constructor(message = 'You do not have permission to perform this action.') {
    super(message, { statusCode: 403, code: 'FORBIDDEN' });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found.') {
    super(message, { statusCode: 404, code: 'NOT_FOUND' });
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource state conflict.', details = []) {
    super(message, { statusCode: 409, code: 'CONFLICT', details });
  }
}

export class DomainValidationError extends AppError {
  constructor(message = 'Unprocessable domain state.', details = []) {
    super(message, { statusCode: 422, code: 'UNPROCESSABLE_ENTITY', details });
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests. Please try again later.') {
    super(message, { statusCode: 429, code: 'RATE_LIMIT_EXCEEDED' });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Required dependency unavailable.', code = 'SERVICE_UNAVAILABLE') {
    super(message, { statusCode: 503, code });
  }
}

export class ExternalProviderError extends AppError {
  constructor(message = 'External AI provider error.', details = []) {
    super(message, { statusCode: 502, code: 'EXTERNAL_PROVIDER_ERROR', details });
  }
}
