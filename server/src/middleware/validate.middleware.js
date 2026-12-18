import { ValidationError } from '../utils/errors.js';

function formatZodIssues(error) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'root',
    issue: issue.message
  }));
}

export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    try {
      if (params) {
        const parsedParams = params.safeParse(req.params);
        if (!parsedParams.success) {
          return next(
            new ValidationError('Invalid route parameters.', formatZodIssues(parsedParams.error))
          );
        }
        req.validatedParams = parsedParams.data;
        req.params = parsedParams.data;
      }

      if (query) {
        const parsedQuery = query.safeParse(req.query);
        if (!parsedQuery.success) {
          return next(
            new ValidationError('Invalid query parameters.', formatZodIssues(parsedQuery.error))
          );
        }
        req.validatedQuery = parsedQuery.data;
      }

      if (body) {
        const parsedBody = body.safeParse(req.body);
        if (!parsedBody.success) {
          return next(
            new ValidationError('The request payload is invalid.', formatZodIssues(parsedBody.error))
          );
        }
        req.validatedBody = parsedBody.data;
        req.body = parsedBody.data;
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}
