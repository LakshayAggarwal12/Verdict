import { checkDatabaseHealth } from '../config/database.js';
import { ENGINE_VERSION } from '../constants/enums.js';
import { metricsRepository } from '../repositories/metrics.repository.js';
import { ServiceUnavailableError } from '../utils/errors.js';

export const operationalController = {
  health(_req, res) {
    res.status(200).json({
      data: {
        status: 'ok',
        service: 'verdict-api',
        engineVersion: ENGINE_VERSION,
        timestamp: new Date().toISOString()
      }
    });
  },

  async ready(_req, res, next) {
    try {
      const dbOk = await checkDatabaseHealth();
      if (!dbOk) {
        return next(new ServiceUnavailableError('Database readiness check failed.'));
      }
      return res.status(200).json({
        data: {
          status: 'ready',
          database: 'connected',
          timestamp: new Date().toISOString()
        }
      });
    } catch {
      return next(new ServiceUnavailableError('Database connection unavailable.'));
    }
  },

  async metrics(req, res, next) {
    try {
      const metrics = await metricsRepository.getTenantMetrics(req.auth.organizationId);
      res.status(200).json({ data: metrics });
    } catch (err) {
      next(err);
    }
  }
};
