package com.decentdecor.workdesk.dto.policy;

import java.time.LocalDate;
import java.util.List;

/**
 * A policy as an employee who is on it sees it (My policies): no amounts, no member list.
 * benefits / whenToUse: one item per line. hasClaimPdf: the insurer's claim PDF can be opened.
 */
public record MyPolicyResponse(
        Long id,
        String policyName,
        String policyNumber,
        LocalDate startDate,
        LocalDate endDate,
        String eligibilityNote,
        List<String> benefits,
        List<String> whenToUse,
        List<String> claimSteps,
        List<String> claimDocuments,
        boolean hasClaimPdf) {
}
