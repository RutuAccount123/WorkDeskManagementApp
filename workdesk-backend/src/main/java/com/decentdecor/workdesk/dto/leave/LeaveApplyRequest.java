package com.decentdecor.workdesk.dto.leave;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * POST /api/leave-requests: dates "yyyy-mm-dd" (both included), the reason, the reporting person (approves first) and
 * handoverId: who covers the work while away; the type: PAID, UNPAID or WEEKLY_OFF. halfDay: FIRST or SECOND for half of one day (paid or unpaid), else empty.
 */
public record LeaveApplyRequest(
        @NotBlank(message = "Choose the first day") String startDate,
        @NotBlank(message = "Choose the last day") String endDate,
        @NotBlank(message = "Write the reason for the leave") @Size(max = 1000, message = "Reason is too long (1000 characters at most)") String reason,
        @NotNull(message = "Choose your reporting person") Long reportingId,
        @NotNull(message = "Choose who takes over your work while you are away") Long handoverId,
        @NotBlank(message = "Choose the type of leave") String leaveType,
        String halfDay) {
}
