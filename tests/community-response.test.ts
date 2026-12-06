import { describe, expect, test } from 'bun:test';
import {
  assessmentCreateSchema, incidentCreateSchema, inTenant, interventionTransitionSchema,
  attachmentScanSchema, nextAssessmentStatus, nextAttachmentScanStatus, nextIncidentStatus, nextInterventionStatus, nextReportStatus,
  publicReportDto, reportCreateSchema, versionMatches,
} from '@/app/api/v1/community/_domain';

const tenant = { userId: 'user-a', organizationId: 'org-a' };
const row = { id: 'row-a', ownerId: 'user-a', organizationId: 'org-a', version: 2 };

describe('community privacy and consent validation', () => {
  test('public reports require explicit public consent and valid coordinates', () => {
    const base = { category: 'flood', description: 'Water entered homes after heavy rainfall.', latitude: -0.28, longitude: 36.07, observedAt: new Date().toISOString() };
    expect(reportCreateSchema.safeParse({ ...base, visibility: 'public' }).success).toBe(false);
    expect(reportCreateSchema.safeParse({ ...base, visibility: 'public', publicConsent: true }).success).toBe(true);
    expect(reportCreateSchema.safeParse({ ...base, latitude: 91 }).success).toBe(false);
    expect(reportCreateSchema.safeParse({ ...base, observedAt: new Date(Date.now() + 60_000).toISOString() }).success).toBe(false);
  });

  test('exact coordinates are public only with public visibility and recorded consent', () => {
    const base = { id: 'report', category: 'flood', description: 'Observed flooding', latitude: -0.28, longitude: 36.07, locationPrecision: 'exact', observedAt: new Date(), visibility: 'public', consentAt: new Date(), status: 'VERIFIED', createdAt: new Date() };
    expect(publicReportDto(base)).toMatchObject({ latitude: -0.28, longitude: 36.07, locationRedacted: false });
    expect(publicReportDto({ ...base, consentAt: null })).toMatchObject({ latitude: null, longitude: null, locationRedacted: true });
    expect(publicReportDto({ ...base, visibility: 'private' })).toMatchObject({ latitude: null, longitude: null, locationRedacted: true });
    expect(publicReportDto({ ...base, locationPrecision: 'approximate' })).toMatchObject({ latitude: null, longitude: null, locationRedacted: true });
  });

  test('tenant checks deny personal and organization boundary crossings', () => {
    expect(inTenant(tenant, row)).toBe(true);
    expect(inTenant(tenant, { ...row, organizationId: 'org-b' })).toBe(false);
    expect(inTenant(tenant, { ...row, ownerId: 'user-b' })).toBe(true);
    expect(inTenant({ userId: 'user-a', organizationId: null }, row)).toBe(false);
    expect(inTenant({ userId: 'user-a', organizationId: null }, { ...row, organizationId: null })).toBe(true);
    expect(versionMatches(row, 1)).toBe(false);
    expect(versionMatches(row, 2)).toBe(true);
  });
});

describe('human workflow state transitions', () => {
  test('reports require submission and cannot skip human review', () => {
    expect(nextReportStatus('DRAFT', 'VERIFIED')).toBeNull();
    expect(nextReportStatus('SUBMITTED', 'VERIFIED')).toBe('VERIFIED');
    expect(nextReportStatus('NEEDS_CLARIFICATION', 'SUBMITTED')).toBe('SUBMITTED');
    expect(nextReportStatus('VERIFIED', 'UNDER_REVIEW')).toBeNull();
    expect(nextReportStatus('SUBMITTED', 'DUPLICATE')).toBe('DUPLICATE');
    expect(nextReportStatus('VERIFIED', 'ARCHIVED')).toBe('ARCHIVED');
    expect(nextReportStatus('PARTIALLY_VERIFIED', 'ARCHIVED')).toBe('ARCHIVED');
    expect(nextReportStatus('REJECTED', 'ARCHIVED')).toBe('ARCHIVED');
    expect(nextReportStatus('DUPLICATE', 'ARCHIVED')).toBe('ARCHIVED');
    expect(nextReportStatus('ARCHIVED', 'VERIFIED')).toBeNull();
    expect(nextReportStatus('UNDER_REVIEW', 'ARCHIVED')).toBeNull();
    expect(nextAttachmentScanStatus('pending', 'clean')).toBe('clean');
    expect(nextAttachmentScanStatus('pending', 'rejected')).toBe('rejected');
    expect(nextAttachmentScanStatus('clean', 'rejected')).toBeNull();
    expect(nextAttachmentScanStatus('rejected', 'clean')).toBeNull();
    expect(nextAttachmentScanStatus('clean', 'pending')).toBeNull();
    expect(attachmentScanSchema.parse({ expectedVersion: 2, status: 'clean', scanner: 'clamav-1.4' })).toEqual({ expectedVersion: 2, status: 'clean', scanner: 'clamav-1.4' });
    expect(() => attachmentScanSchema.parse({ expectedVersion: 2, status: 'pending', scanner: 'clamav-1.4' })).toThrow();
    expect(() => attachmentScanSchema.parse({ expectedVersion: 2, status: 'clean', scanner: '  ' })).toThrow();
  });

  test('incidents support assignment, monitoring and reasoned closure only from live states', () => {
    expect(nextIncidentStatus('open', 'assign')).toBe('assigned');
    expect(nextIncidentStatus('assigned', 'monitor')).toBe('monitoring');
    expect(nextIncidentStatus('monitoring', 'close')).toBe('closed');
    expect(nextIncidentStatus('closed', 'assign')).toBeNull();
    expect(nextIncidentStatus('draft', 'close')).toBeNull();
  });

  test('field assessments require assignment, findings and review in order', () => {
    expect(nextAssessmentStatus('draft', 'submit')).toBeNull();
    expect(nextAssessmentStatus('draft', 'assign')).toBe('assigned');
    expect(nextAssessmentStatus('assigned', 'submit')).toBe('submitted');
    expect(nextAssessmentStatus('submitted', 'review', 'approved')).toBe('approved');
    expect(nextAssessmentStatus('submitted', 'review', 'rejected')).toBe('rejected');
    expect(nextAssessmentStatus('approved', 'review', 'rejected')).toBeNull();
  });

  test('interventions cannot start without human authorization or skip completion', () => {
    expect(nextInterventionStatus('draft', 'start')).toBeNull();
    expect(nextInterventionStatus('draft', 'submit')).toBe('review');
    expect(nextInterventionStatus('review', 'authorize')).toBe('approved');
    expect(nextInterventionStatus('approved', 'start')).toBe('active');
    expect(nextInterventionStatus('active', 'monitor')).toBe('monitoring');
    expect(nextInterventionStatus('monitoring', 'complete')).toBe('completed');
    expect(nextInterventionStatus('completed', 'cancel')).toBeNull();
  });

  test('direct analyst incidents require complete data and checklists/findings are bounded', () => {
    expect(incidentCreateSchema.safeParse({ severity: 'warning' }).success).toBe(false);
    expect(incidentCreateSchema.safeParse({ sourceReportId: 'report', severity: 'warning' }).success).toBe(true);
    expect(assessmentCreateSchema.safeParse({ incidentId: 'incident', title: 'Assessment', checklistJson: [] }).success).toBe(false);
    expect(interventionTransitionSchema.safeParse({ action: 'authorize', expectedVersion: 1, rationale: 'too short' }).success).toBe(false);
    expect(interventionTransitionSchema.safeParse({ action: 'complete', expectedVersion: 1, outcomeJson: {} }).success).toBe(false);
  });
});
