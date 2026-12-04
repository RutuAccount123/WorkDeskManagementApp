package com.decentdecor.workdesk.entity.json;

/** One "How to claim" PDF as listed on a policy: the file itself is in policy_claim_file. */
public record ClaimFile(Long id, String fileName, int sizeBytes) {
}
