package com.decentdecor.workdesk.dto.leave;

import com.decentdecor.workdesk.dto.common.PersonRef;
import java.time.Instant;
import java.time.LocalDate;

/**
 * One leave request. days: leave days without Sundays and office holidays.
 * reporting: the reporting person, who answers first; reportingStatus PENDING, APPROVED or REJECTED (null: no first step).
 * step: who must answer now: REPORTING, APPROVER, or null when the request is no longer waiting.
 * leaveType: PAID, UNPAID or WEEKLY_OFF; workingSunday: for a weekly off, the Sunday that becomes a working day.
 * halfDay: FIRST or SECOND for a half day (days is then 0.5), else null. handover: who covers the work while away.
 */
public record LeaveRequestResponse(Long id, PersonRef employee, LocalDate startDate, LocalDate endDate, double days,
                                   String reason, String status, PersonRef approver, PersonRef decidedBy,
                                   Instant decidedAt, String decisionNote, Instant createdAt,
                                   PersonRef reporting, String reportingStatus, Instant reportingDecidedAt,
                                   String reportingNote, String step, String leaveType, LocalDate workingSunday,
                                   String halfDay, PersonRef handover) {
}
