/**
 * Session security hardening migration.
 * - Adds users.token_version so logout and token-reuse detection immediately invalidate active access tokens.
 * - Adds refresh_tokens.family_id and replaced_by_hash for refresh-token family tracking and reuse detection.
 */
export async function up(pgm) {
  pgm.addColumns('users', {
    token_version: {
      type: 'integer',
      notNull: true,
      default: 1
    }
  });

  pgm.addColumns('refresh_tokens', {
    family_id: {
      type: 'uuid',
      notNull: true,
      default: pgm.func('gen_random_uuid()')
    },
    replaced_by_hash: {
      type: 'char(64)'
    }
  });

  pgm.createIndex('refresh_tokens', ['family_id'], {
    name: 'idx_refresh_tokens_family_id'
  });
}

export async function down(pgm) {
  pgm.dropIndex('refresh_tokens', ['family_id'], {
    name: 'idx_refresh_tokens_family_id',
    ifExists: true
  });

  pgm.dropColumns('refresh_tokens', ['family_id', 'replaced_by_hash'], {
    ifExists: true
  });

  pgm.dropColumns('users', ['token_version'], {
    ifExists: true
  });
}
