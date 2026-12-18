/**
 * Immutability & integrity triggers for published policy versions,
 * customer messages, and decisions.
 */
export async function up(pgm) {
  pgm.sql(`
    CREATE OR REPLACE FUNCTION prevent_customer_message_mutation()
    RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'customer_messages are immutable after ingestion';
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_customer_messages_immutable
    BEFORE UPDATE OR DELETE ON customer_messages
    FOR EACH ROW EXECUTE FUNCTION prevent_customer_message_mutation();

    CREATE OR REPLACE FUNCTION prevent_published_policy_mutation()
    RETURNS trigger AS $$
    BEGIN
      IF OLD.status = 'published' AND (
        NEW.source_text IS DISTINCT FROM OLD.source_text OR
        NEW.effective_from IS DISTINCT FROM OLD.effective_from OR
        NEW.effective_to IS DISTINCT FROM OLD.effective_to OR
        NEW.version_number IS DISTINCT FROM OLD.version_number OR
        NEW.metadata IS DISTINCT FROM OLD.metadata
      ) THEN
        RAISE EXCEPTION 'Published policy_versions are immutable';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_policy_versions_immutable
    BEFORE UPDATE ON policy_versions
    FOR EACH ROW EXECUTE FUNCTION prevent_published_policy_mutation();

    CREATE OR REPLACE FUNCTION prevent_decision_content_mutation()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'decisions cannot be deleted';
      END IF;
      IF (
        NEW.decision IS DISTINCT FROM OLD.decision OR
        NEW.reason_code IS DISTINCT FROM OLD.reason_code OR
        NEW.explanation IS DISTINCT FROM OLD.explanation OR
        NEW.missing_fields IS DISTINCT FROM OLD.missing_fields OR
        NEW.decisive_rule_id IS DISTINCT FROM OLD.decisive_rule_id OR
        NEW.policy_version_id IS DISTINCT FROM OLD.policy_version_id OR
        NEW.engine_version IS DISTINCT FROM OLD.engine_version OR
        NEW.input_snapshot IS DISTINCT FROM OLD.input_snapshot OR
        NEW.sequence_number IS DISTINCT FROM OLD.sequence_number
      ) THEN
        RAISE EXCEPTION 'decisions are immutable; only is_current may be updated on re-evaluation';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_decisions_immutable
    BEFORE UPDATE OR DELETE ON decisions
    FOR EACH ROW EXECUTE FUNCTION prevent_decision_content_mutation();
  `);
}

export async function down(pgm) {
  pgm.sql(`
    DROP TRIGGER IF EXISTS trg_decisions_immutable ON decisions;
    DROP FUNCTION IF EXISTS prevent_decision_content_mutation();
    DROP TRIGGER IF EXISTS trg_policy_versions_immutable ON policy_versions;
    DROP FUNCTION IF EXISTS prevent_published_policy_mutation();
    DROP TRIGGER IF EXISTS trg_customer_messages_immutable ON customer_messages;
    DROP FUNCTION IF EXISTS prevent_customer_message_mutation();
  `);
}
