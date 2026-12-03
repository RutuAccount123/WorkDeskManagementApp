package com.decentdecor.workdesk.dto.policy;

import com.decentdecor.workdesk.entity.json.PolicyCriterion;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * A policy's eligibility checklist sent to an employee. status: PENDING, SUBMITTED or CANCELLED.
 * criteria: only in the employee's own list (what they have to fill). overdue: still pending after dueDate.
 */
public record InviteResponse(
        Long id,
        Long policyId,
        String policyName,
        Long employeeId,
        String employeeName,
        String employeeCode,
        LocalDate dueDate,
        boolean overdue,
        String status,
        String sentBy,
        Instant sentAt,
        Long requestId,
        List<PolicyCriterion> criteria) {
}
