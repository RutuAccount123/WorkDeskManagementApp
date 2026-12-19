package com.decentdecor.workdesk.entity.enums;

public enum NotificationType {
    TASK_ASSIGNED,
    REVIEW_ASSIGNED,
    TASK_SUBMITTED,
    TASK_APPROVED,
    TASK_REOPENED,
    COMMENT,
    DUE_SOON,
    /** "Due tomorrow" / "Due today": the only kind shown as a desktop pop-up. */
    DAY_REMINDER,
    OVERDUE,
    DAILY_DIGEST,
    WORKFLOW_STEP,
    WORKFLOW_DONE,
    TICKET_RAISED,
    TICKET_RESOLVED,
    LEAVE_ADDED,
    /** A policy's eligibility checklist to fill (My policies -> Requests). */
    POLICY_REQUEST,
    /** A new leave request for the leave approver (Leave -> To approve). */
    LEAVE_REQUEST,
    /** My leave request was approved or rejected (Leave -> My requests). */
    LEAVE_DECIDED,
    /** A leave was approved and the employee handed their work to you. */
    LEAVE_HANDOVER,
    /** Someone sent me a note (Notes -> Received). */
    NOTE_RECEIVED,
    /** I (or my team) got an award (Events). */
    ACHIEVEMENT,
    /** A company event was posted or changed, or it is tomorrow (Events). */
    COMPANY_EVENT,
    /** A new post on the bulletin board (top bar -> Bulletin). */
    BULLETIN
}
