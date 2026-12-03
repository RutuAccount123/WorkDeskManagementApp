package com.decentdecor.workdesk.dto.policy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * One policy notice. kind: BEFORE (daysBefore set) or EXPIRED.
 * emailStatus: SENT, FAILED (emailError says why), NOT_SET_UP (the server has no mail settings), NO_RECIPIENTS.
 */
public record PolicyReminderResponse(
        Long id,
        Long policyId,
        String policyName,
        String kind,
        Integer daysBefore,
        LocalDate dueDate,
        String message,
        String emailStatus,
        List<String> emailTo,
        String emailError,
        Instant createdAt,
        boolean read) {
}
