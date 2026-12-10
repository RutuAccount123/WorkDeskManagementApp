package com.decentdecor.workdesk.dto.leave;

import jakarta.validation.constraints.Size;

/** POST /api/leave-requests/{id}/approve or /reject: an optional note for the employee. */
public record LeaveDecisionRequest(@Size(max = 1000, message = "Note is too long (1000 characters at most)") String note) {
}
