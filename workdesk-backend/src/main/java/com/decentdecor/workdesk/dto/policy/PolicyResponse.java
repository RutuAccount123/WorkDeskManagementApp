package com.decentdecor.workdesk.dto.policy;

import com.decentdecor.workdesk.entity.json.ClaimFile;
import com.decentdecor.workdesk.entity.json.PolicyCriterion;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record PolicyResponse(
        Long id,
        String policyName,
        String policyNumber,
        String branch,
        LocalDate startDate,
        LocalDate endDate,
        BigDecimal annualAmount,
        Integer peopleCount,
        BigDecimal sumInsured,
        String holderCompany,
        String holderName,
        String status,
        List<String> reminderEmails,
        /** eligibility checklist shown on the share link */
        List<PolicyCriterion> criteria,
        /** secret part of the share link (/p/{token}); null = sharing is off */
        String joinToken,
        /** how to claim: steps, documents needed, and the uploaded PDF documents */
        List<String> claimSteps,
        List<String> claimDocuments,
        List<ClaimFile> claimFiles,
        /** member list columns besides Name */
        List<String> memberColumns,
        /** what employees see on My policies */
        String eligibilityNote,
        String benefits,
        String whenToUse,
        Instant createdAt,
        Instant updatedAt) {
}
