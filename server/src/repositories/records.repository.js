import { getDb } from './db.js';

export const recordsRepository = {
  async upsertTransaction(
    {
      organizationId,
      customerId = null,
      externalTransactionRef,
      transactionType,
      transactionStatus,
      amountMinor = null,
      currency = null,
      occurredAt,
      productRef = null,
      sourceSystem,
      sourceRecordRef,
      rawPayload,
      contentHash
    },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO transaction_records (
        organization_id, customer_id, external_transaction_ref, transaction_type,
        transaction_status, amount_minor, currency, occurred_at, product_ref,
        source_system, source_record_ref, raw_payload, content_hash
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
      ON CONFLICT (organization_id, source_system, source_record_ref)
      DO NOTHING
      RETURNING *, true AS inserted`,
      [
        organizationId,
        customerId,
        externalTransactionRef,
        transactionType,
        transactionStatus,
        amountMinor,
        currency,
        occurredAt,
        productRef,
        sourceSystem,
        sourceRecordRef,
        JSON.stringify(rawPayload),
        contentHash
      ]
    );

    if (rows[0]) {
      return rows[0];
    }

    const existing = await getDb(client).query(
      `SELECT *, false AS inserted
       FROM transaction_records
       WHERE organization_id = $1 AND source_system = $2 AND source_record_ref = $3`,
      [organizationId, sourceSystem, sourceRecordRef]
    );
    return existing.rows[0] || null;
  },

  async findTransactionByExternalRef(organizationId, externalTransactionRef, client) {
    const { rows } = await getDb(client).query(
      `SELECT * FROM transaction_records
       WHERE organization_id = $1 AND external_transaction_ref = $2`,
      [organizationId, externalTransactionRef]
    );
    return rows[0] || null;
  },

  async listTransactions(
    organizationId,
    { customerId, externalTransactionRef, transactionType, transactionStatus, limit = 20, offset = 0 } = {},
    client
  ) {
    const conditions = ['organization_id = $1'];
    const params = [organizationId];
    let idx = 2;

    if (customerId) {
      conditions.push(`customer_id = $${idx++}`);
      params.push(customerId);
    }
    if (externalTransactionRef) {
      conditions.push(`external_transaction_ref = $${idx++}`);
      params.push(externalTransactionRef);
    }
    if (transactionType) {
      conditions.push(`transaction_type = $${idx++}`);
      params.push(transactionType);
    }
    if (transactionStatus) {
      conditions.push(`transaction_status = $${idx++}`);
      params.push(transactionStatus);
    }

    const whereClause = conditions.join(' AND ');
    const countRes = await getDb(client).query(
      `SELECT COUNT(*)::int AS total FROM transaction_records WHERE ${whereClause}`,
      params
    );
    const dataRes = await getDb(client).query(
      `SELECT * FROM transaction_records
       WHERE ${whereClause}
       ORDER BY occurred_at DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );
    return { rows: dataRes.rows, total: countRes.rows[0]?.total ?? 0 };
  },

  async upsertException(
    {
      organizationId,
      customerId = null,
      transactionRecordId = null,
      exceptionCode,
      status,
      extensionDays = null,
      validFrom = null,
      validUntil = null,
      authorizedByRef = null,
      sourceSystem,
      sourceRecordRef,
      recordedAt,
      rawPayload,
      contentHash
    },
    client
  ) {
    const { rows } = await getDb(client).query(
      `INSERT INTO exception_entries (
        organization_id, customer_id, transaction_record_id, exception_code, status,
        extension_days, valid_from, valid_until, authorized_by_ref,
        source_system, source_record_ref, recorded_at, raw_payload, content_hash
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14)
      ON CONFLICT (organization_id, source_system, source_record_ref)
      DO NOTHING
      RETURNING *, true AS inserted`,
      [
        organizationId,
        customerId,
        transactionRecordId,
        exceptionCode,
        status,
        extensionDays,
        validFrom,
        validUntil,
        authorizedByRef,
        sourceSystem,
        sourceRecordRef,
        recordedAt,
        JSON.stringify(rawPayload),
        contentHash
      ]
    );

    if (rows[0]) {
      return rows[0];
    }

    const existing = await getDb(client).query(
      `SELECT *, false AS inserted
       FROM exception_entries
       WHERE organization_id = $1 AND source_system = $2 AND source_record_ref = $3`,
      [organizationId, sourceSystem, sourceRecordRef]
    );
    return existing.rows[0] || null;
  },

  async findMatchingExceptions(organizationId, { customerId = null, transactionRecordId = null } = {}, client) {
    if (!customerId && !transactionRecordId) {
      return [];
    }
    const conditions = ['organization_id = $1'];
    const params = [organizationId];
    const matchers = [];
    let idx = 2;

    if (transactionRecordId) {
      matchers.push(`transaction_record_id = $${idx++}`);
      params.push(transactionRecordId);
    }
    if (customerId) {
      matchers.push(`(customer_id = $${idx++} AND transaction_record_id IS NULL)`);
      params.push(customerId);
    }

    conditions.push(`(${matchers.join(' OR ')})`);
    const { rows } = await getDb(client).query(
      `SELECT * FROM exception_entries
       WHERE ${conditions.join(' AND ')}
       ORDER BY recorded_at DESC, created_at DESC`,
      params
    );
    return rows;
  },

  async listExceptions(organizationId, { customerId, transactionRecordId, status, exceptionCode, limit = 20, offset = 0 } = {}, client) {
    const conditions = ['organization_id = $1'];
    const params = [organizationId];
    let idx = 2;

    if (customerId) {
      conditions.push(`customer_id = $${idx++}`);
      params.push(customerId);
    }
    if (transactionRecordId) {
      conditions.push(`transaction_record_id = $${idx++}`);
      params.push(transactionRecordId);
    }
    if (status) {
      conditions.push(`status = $${idx++}`);
      params.push(status);
    }
    if (exceptionCode) {
      conditions.push(`exception_code = $${idx++}`);
      params.push(exceptionCode);
    }

    const whereClause = conditions.join(' AND ');
    const countRes = await getDb(client).query(
      `SELECT COUNT(*)::int AS total FROM exception_entries WHERE ${whereClause}`,
      params
    );
    const dataRes = await getDb(client).query(
      `SELECT * FROM exception_entries
       WHERE ${whereClause}
       ORDER BY recorded_at DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );
    return { rows: dataRes.rows, total: countRes.rows[0]?.total ?? 0 };
  }
};
