import { withTransaction } from '../config/database.js';
import { reviewsRepository } from '../repositories/reviews.repository.js';
import { usersRepository } from '../repositories/users.repository.js';
import { casesRepository } from '../repositories/cases.repository.js';
import { auditRepository } from '../repositories/audit.repository.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { formatPaginatedResponse, parsePagination } from '../utils/pagination.js';

export const reviewsService = {
  async listReviews(organizationId, query) {
    const pagination = parsePagination(query);
    const { rows, total } = await reviewsRepository.list(organizationId, {
      status: query.status,
      assignedTo: query.assignedTo,
      caseId: query.caseId,
      limit: pagination.limit,
      offset: pagination.offset
    });
    return formatPaginatedResponse(rows, total, pagination);
  },

  async assignReview({ organizationId, userId, reviewId, assignedTo, requestMeta = {} }) {
    const review = await reviewsRepository.findById(reviewId, organizationId);
    if (!review) {
      throw new NotFoundError('Review item not found.');
    }
    const assignee = await usersRepository.findById(assignedTo, organizationId);
    if (!assignee || assignee.status !== 'active') {
      throw new NotFoundError('Assigned reviewer not found in organization.');
    }

    return withTransaction(async (client) => {
      const updated = await reviewsRepository.assign(reviewId, organizationId, assignedTo, client);
      if (!updated) {
        throw new ConflictError('Review is already resolved or dismissed.');
      }

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          caseId: review.case_id,
          eventType: 'REVIEW_ASSIGNED',
          entityType: 'review',
          entityId: reviewId,
          beforeState: { assignedTo: review.assigned_to, status: review.status },
          afterState: { assignedTo: updated.assigned_to, status: updated.status },
          metadata: requestMeta
        },
        client
      );

      return updated;
    });
  },

  async resolveReview({
    organizationId,
    userId,
    reviewId,
    resolution,
    reviewerNotes = null,
    dismiss = false,
    requestMeta = {}
  }) {
    const review = await reviewsRepository.findById(reviewId, organizationId);
    if (!review) {
      throw new NotFoundError('Review item not found.');
    }

    return withTransaction(async (client) => {
      const targetStatus = dismiss ? 'dismissed' : 'resolved';
      const updated = await reviewsRepository.resolve(
        reviewId,
        organizationId,
        { resolution, reviewerNotes, status: targetStatus },
        client
      );
      if (!updated) {
        throw new ConflictError('Review is already resolved or dismissed.');
      }

      // Human resolution never overwrites the automated decision; update case status to decided/closed.
      await casesRepository.updateStatus(review.case_id, organizationId, 'decided', {}, client);

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          caseId: review.case_id,
          eventType: 'REVIEW_RESOLVED',
          entityType: 'review',
          entityId: reviewId,
          beforeState: { status: review.status, resolution: review.resolution },
          afterState: {
            status: updated.status,
            resolution: updated.resolution,
            automatedDecisionId: review.decision_id
          },
          metadata: requestMeta
        },
        client
      );

      return updated;
    });
  },

  async addNote({ organizationId, userId, reviewId, note, requestMeta = {} }) {
    const review = await reviewsRepository.findById(reviewId, organizationId);
    if (!review) {
      throw new NotFoundError('Review item not found.');
    }

    return withTransaction(async (client) => {
      const savedNote = await reviewsRepository.addNote(
        {
          organizationId,
          reviewId,
          authorUserId: userId,
          note
        },
        client
      );

      await auditRepository.create(
        {
          organizationId,
          actorUserId: userId,
          caseId: review.case_id,
          eventType: 'REVIEW_NOTE_ADDED',
          entityType: 'review_note',
          entityId: savedNote.id,
          afterState: { reviewId },
          metadata: requestMeta
        },
        client
      );

      return savedNote;
    });
  }
};
