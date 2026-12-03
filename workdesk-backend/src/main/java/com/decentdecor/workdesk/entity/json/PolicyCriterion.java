package com.decentdecor.workdesk.entity.json;

/** One eligibility point of a policy (stored in policy.criteria, jsonb). needsDocument: a PDF must be sent for it. */
public record PolicyCriterion(String text, boolean needsDocument) {
}
