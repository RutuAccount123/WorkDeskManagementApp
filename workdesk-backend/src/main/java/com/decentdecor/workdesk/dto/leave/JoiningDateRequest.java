package com.decentdecor.workdesk.dto.leave;

/** PUT /api/leave-requests/joining-date/{employeeId}: "yyyy-mm-dd", or empty to remove it. */
public record JoiningDateRequest(String joiningDate) {
}
