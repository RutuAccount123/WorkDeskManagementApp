package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Send a policy's eligibility checklist to employees in Work Desk. dueDate: reply by ("2026-12-20"), or empty. */
public record InviteRequest(
        @NotEmpty(message = "Choose at least one employee")
        @Size(max = 500, message = "Choose at most 500 employees at a time") List<@NotNull Long> employeeIds,
        String dueDate) {
}
