package com.decentdecor.workdesk.dto.policy;

import com.decentdecor.workdesk.entity.json.RequestCriterion;
import java.time.Instant;
import java.util.List;

/** A request to join a policy, sent through its share link. status: PENDING, ACCEPTED or REJECTED. */
public record JoinRequestResponse(
        Long id,
        Long policyId,
        String fullName,
        String phone,
        List<RequestCriterion> criteria,
        List<DocumentInfo> documents,
        String status,
        String rejectReason,
        Instant submittedAt,
        Instant decidedAt,
        String decidedBy,
        /** set when sent from inside Work Desk: "Priya Sharma (EMP-101)" */
        String fromEmployee) {

    /** A PDF sent with the request (without its contents). */
    public record DocumentInfo(Long id, int criterionIndex, String fileName, String contentType, int sizeBytes) {
    }
}
