package com.decentdecor.workdesk.dto.policy;

import com.decentdecor.workdesk.entity.json.ClaimFile;
import java.time.LocalDate;
import java.util.List;

/**
 * A policy as an employee who is on it sees it (My policies): no amounts, no member list.
 * benefits / whenToUse: one item per line. claimFiles: the "How to claim" PDFs they can open.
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
        List<ClaimFile> claimFiles) {
}
