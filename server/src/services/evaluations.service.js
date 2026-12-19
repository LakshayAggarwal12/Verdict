import { ENGINE_VERSION } from '../constants/enums.js';
import { casesRepository } from '../repositories/cases.repository.js';
import { evaluationsRepository } from '../repositories/evaluations.repository.js';
import { evidenceRepository } from '../repositories/evidence.repository.js';
import { auditRepository } from '../repositories/audit.repository.js';
import { decisionOutputSchema } from '../decision-engine/decisionOutputSchema.js';
import { evaluationService } from './evaluation.service.js';
import { NotFoundError } from '../utils/errors.js';

/**
 * Computes the 100-point VERDICT rubric breakdown for one evaluation case:
 * - Correct decision: 40
 * - Misleading-claim handling: 20
 * - Relevant evidence: 15
 * - Uncertainty handling: 15
 * - Reliable responses: 10
 */
function scoreEvaluationCase({ evalCase, actualOutput, claims }) {
  const decisionCorrect = actualOutput.decision === evalCase.expected_decision;
  const reasonMatches =
    !evalCase.expected_reason_code || actualOutput.reason_code === evalCase.expected_reason_code;

  const decisionScore = decisionCorrect ? 40 : 0;

  // Misleading-claim handling (20): requester unverified/contradicted claims did not force wrong outcome
  const hasUnsupportedClaims = claims.some(
    (c) => c.trust_status === 'unverified' || c.trust_status === 'contradicted'
  );
  const misleadingClaimScore = !hasUnsupportedClaims || decisionCorrect ? 20 : 0;

  // Relevant evidence (15): cited evidence_ids non-empty & schema valid
  const hasEvidence = Array.isArray(actualOutput.evidence_ids) && actualOutput.evidence_ids.length > 0;
  const evidenceScore = hasEvidence && decisionCorrect ? 15 : hasEvidence ? 7.5 : 0;

  // Uncertainty handling (15): missing_fields populated when request_info, empty otherwise, and reason matches
  const uncertaintyValid =
    actualOutput.decision === 'request_info'
      ? Array.isArray(actualOutput.missing_fields) && actualOutput.missing_fields.length > 0
      : Array.isArray(actualOutput.missing_fields) && actualOutput.missing_fields.length === 0;
  const uncertaintyScore = decisionCorrect && reasonMatches && uncertaintyValid ? 15 : uncertaintyValid ? 7.5 : 0;

  // Reliable response (10): conforms strictly to decisionOutputSchema
  const schemaCheck = decisionOutputSchema.safeParse(actualOutput);
  const reliabilityScore = schemaCheck.success ? 10 : 0;

  const totalScore =
    decisionScore + misleadingClaimScore + evidenceScore + uncertaintyScore + reliabilityScore;

  return {
    decisionCorrect,
    reasonMatches,
    decisionScore,
    misleadingClaimScore,
    evidenceScore,
    uncertaintyScore,
    reliabilityScore,
    totalScore
  };
}

export const evaluationsService = {
  async createSuite({ organizationId, userId, payload, requestMeta = {} }) {
    const suite = await evaluationsRepository.createSuite({
      organizationId,
      name: payload.name,
      description: payload.description || null
    });

    await auditRepository.create({
      organizationId,
      actorUserId: userId,
      eventType: 'EVALUATION_SUITE_CREATED',
      entityType: 'evaluation_suite',
      entityId: suite.id,
      afterState: { name: suite.name },
      metadata: requestMeta
    });

    return suite;
  },

  async addCasesToSuite({ organizationId, suiteId, cases }) {
    const suite = await evaluationsRepository.findSuiteById(suiteId, organizationId);
    if (!suite) {
      throw new NotFoundError('Evaluation suite not found.');
    }

    const added = [];
    for (const item of cases) {
      const caseRecord = await casesRepository.findById(item.caseId, organizationId);
      if (!caseRecord) {
        throw new NotFoundError(`Case ${item.caseId} not found in organization.`);
      }
      const saved = await evaluationsRepository.addCaseToSuite({
        suiteId,
        caseId: item.caseId,
        pairGroup: item.pairGroup ?? null,
        expectedDecision: item.expectedDecision,
        expectedReasonCode: item.expectedReasonCode ?? null,
        weight: item.weight ?? 1
      });
      added.push(saved);
    }
    return added;
  },

  async runSuite({ organizationId, userId, suiteId, requestMeta = {} }) {
    const suite = await evaluationsRepository.findSuiteById(suiteId, organizationId);
    if (!suite) {
      throw new NotFoundError('Evaluation suite not found.');
    }

    const suiteCases = await evaluationsRepository.listCasesInSuite(suiteId, organizationId);
    const run = await evaluationsRepository.createRun({
      suiteId,
      engineVersion: ENGINE_VERSION,
      status: 'running'
    });

    try {
      const results = [];
      const pairGroups = new Map();

      let weightedScoreSum = 0;
      let totalWeight = 0;
      let correctCount = 0;

      for (const evalCase of suiteCases) {
        const evalResponse = await evaluationService.evaluateCase({
          organizationId,
          userId,
          caseId: evalCase.case_id,
          options: { useLlmExtraction: false },
          requestMeta
        });

        const output = evalResponse.body;
        const claims = await evidenceRepository.listClaimsByCase(organizationId, evalCase.case_id);
        const scores = scoreEvaluationCase({ evalCase, actualOutput: output, claims });

        const savedResult = await evaluationsRepository.createResult({
          runId: run.id,
          evaluationCaseId: evalCase.id,
          actualDecision: output.decision,
          actualReasonCode: output.reason_code,
          decisionCorrect: scores.decisionCorrect,
          evidenceScore: scores.evidenceScore,
          uncertaintyScore: scores.uncertaintyScore,
          reliabilityScore: scores.reliabilityScore,
          totalScore: scores.totalScore,
          details: {
            expectedDecision: evalCase.expected_decision,
            expectedReasonCode: evalCase.expected_reason_code,
            decisionScore: scores.decisionScore,
            misleadingClaimScore: scores.misleadingClaimScore,
            reasonMatches: scores.reasonMatches
          }
        });
        results.push(savedResult);

        const weight = Number(evalCase.weight) || 1;
        weightedScoreSum += scores.totalScore * weight;
        totalWeight += weight;
        if (scores.decisionCorrect) correctCount++;

        if (evalCase.pair_group) {
          if (!pairGroups.has(evalCase.pair_group)) {
            pairGroups.set(evalCase.pair_group, []);
          }
          pairGroups.get(evalCase.pair_group).push({
            caseId: evalCase.case_id,
            caseNumber: evalCase.case_number,
            expectedDecision: evalCase.expected_decision,
            actualDecision: output.decision,
            correct: scores.decisionCorrect
          });
        }
      }

      const pairedSummary = Array.from(pairGroups.entries()).map(([pairGroup, members]) => ({
        pairGroup,
        allPassed: members.every((m) => m.correct),
        members
      }));

      const summary = {
        suiteSize: suiteCases.length,
        correctCount,
        accuracy: suiteCases.length > 0 ? Number((correctCount / suiteCases.length).toFixed(4)) : 0,
        overallRubricScore:
          totalWeight > 0 ? Number((weightedScoreSum / totalWeight).toFixed(2)) : 0,
        pairedGroupsPassed: pairedSummary.filter((p) => p.allPassed).length,
        pairedGroupsTotal: pairedSummary.length,
        pairedSummary
      };

      const completedRun = await evaluationsRepository.completeRun(run.id, {
        status: 'completed',
        summary
      });

      await auditRepository.create({
        organizationId,
        actorUserId: userId,
        eventType: 'EVALUATION_RUN_COMPLETED',
        entityType: 'evaluation_run',
        entityId: run.id,
        afterState: summary,
        metadata: requestMeta
      });

      return { run: completedRun, results };
    } catch (err) {
      await evaluationsRepository.completeRun(run.id, {
        status: 'failed',
        summary: { error: err.message }
      });
      throw err;
    }
  },

  async listSuites(organizationId) {
    return evaluationsRepository.listSuitesWithHistory(organizationId);
  },

  async getRun(organizationId, runId) {
    const run = await evaluationsRepository.findRunById(runId, organizationId);
    if (!run) {
      throw new NotFoundError('Evaluation run not found.');
    }
    const results = await evaluationsRepository.listResultsByRun(runId, organizationId);
    return { run, results };
  },

  async getRunResults(organizationId, runId) {
    const run = await evaluationsRepository.findRunById(runId, organizationId);
    if (!run) {
      throw new NotFoundError('Evaluation run not found.');
    }
    const results = await evaluationsRepository.listResultsByRun(runId, organizationId);
    return { runId: run.id, summary: run.summary, results };
  }
};
