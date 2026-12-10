package com.decentdecor.workdesk.dto.leave;

/** PUT /api/leave-requests/settings: the person who decides leave requests (null = nobody). */
public record LeaveSettingsRequest(Long approverId) {
}
