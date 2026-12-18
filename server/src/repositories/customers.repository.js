import { getDb } from './db.js';

export const customersRepository = {
  async findById(id, organizationId, client) {
    const { rows } = await getDb(client).query(
      `SELECT id, organization_id, external_customer_ref, display_name, email, metadata, created_at, updated_at
       FROM customers
       WHERE id = $1 AND organization_id = $2`,
      [id, organizationId]
    );
    return rows[0] || null;
  },

  async findByExternalRef(organizationId, externalCustomerRef, client) {
    const { rows } = await getDb(client).query(
      `SELECT id, organization_id, external_customer_ref, display_name, email, metadata, created_at, updated_at
       FROM customers
       WHERE organization_id = $1 AND external_customer_ref = $2`,
      [organizationId, externalCustomerRef]
    );
    return rows[0] || null;
  },

  async upsertByExternalRef({ organizationId, externalCustomerRef, displayName = null, email = null, metadata = {} }, client) {
    if (!externalCustomerRef) {
      const { rows } = await getDb(client).query(
        `INSERT INTO customers (organization_id, display_name, email, metadata)
         VALUES ($1, $2, $3, $4::jsonb)
         RETURNING id, organization_id, external_customer_ref, display_name, email, metadata, created_at, updated_at`,
        [organizationId, displayName, email, JSON.stringify(metadata)]
      );
      return rows[0];
    }

    const { rows } = await getDb(client).query(
      `INSERT INTO customers (organization_id, external_customer_ref, display_name, email, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (organization_id, external_customer_ref) WHERE external_customer_ref IS NOT NULL
       DO UPDATE SET
         display_name = COALESCE(EXCLUDED.display_name, customers.display_name),
         email = COALESCE(EXCLUDED.email, customers.email),
         metadata = customers.metadata || EXCLUDED.metadata,
         updated_at = NOW()
       RETURNING id, organization_id, external_customer_ref, display_name, email, metadata, created_at, updated_at`,
      [organizationId, externalCustomerRef, displayName, email, JSON.stringify(metadata)]
    );
    return rows[0];
  }
};
