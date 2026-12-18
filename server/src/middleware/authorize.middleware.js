import { ROLE_CAPABILITIES } from '../constants/enums.js';
import { AuthorizationError, AuthenticationError } from '../utils/errors.js';

export function requireRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth) {
      return next(new AuthenticationError());
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(new AuthorizationError('Insufficient role permissions for this operation.'));
    }
    return next();
  };
}

export function requireCapability(capability) {
  const allowedRoles = ROLE_CAPABILITIES[capability];
  if (!allowedRoles) {
    throw new Error(`Unknown capability: ${capability}`);
  }
  return requireRoles(...allowedRoles);
}
