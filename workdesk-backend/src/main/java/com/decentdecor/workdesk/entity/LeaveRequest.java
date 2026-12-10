package com.decentdecor.workdesk.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Table: leave_request. Someone asking for leave; status PENDING, APPROVED, REJECTED or CANCELLED.
 * First the reporting person approves (reportingStatus PENDING -> APPROVED), then the leave approver decides.
 * reportingStatus is null when there is no separate first step.
 */
@Entity
@Table(name = "leave_request")
public class LeaveRequest {
    public static final String PENDING = "PENDING";
    public static final String APPROVED = "APPROVED";
    public static final String REJECTED = "REJECTED";
    public static final String CANCELLED = "CANCELLED";

    public static final String PAID = "PAID";
    public static final String UNPAID = "UNPAID";
    public static final String WEEKLY_OFF = "WEEKLY_OFF";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id", nullable = false)
    private Employee employee;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date", nullable = false)
    private LocalDate endDate;

    /** PAID, UNPAID or WEEKLY_OFF (one day; that week's Sunday becomes a working day). */
    @Column(name = "leave_type", nullable = false, length = 10)
    private String leaveType = UNPAID;

    /** FIRST or SECOND half of the one day, or null for full days. */
    @Column(name = "half_day", length = 6)
    private String halfDay;

    /** Leave days, not counting Sundays and office holidays. */
    @Column(name = "days", nullable = false)
    private int days;

    @Column(name = "reason", nullable = false, length = 1000)
    private String reason = "";

    @Column(name = "status", nullable = false, length = 10)
    private String status = PENDING;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approver_id")
    private Employee approver;

    /** The person who covers the employee's work while they are away. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "handover_id")
    private Employee handover;

    /** The reporting person the employee chose: approves or rejects first. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reporting_id")
    private Employee reporting;

    @Column(name = "reporting_status", length = 10)
    private String reportingStatus;

    @Column(name = "reporting_decided_at")
    private Instant reportingDecidedAt;

    @Column(name = "reporting_note", nullable = false, length = 1000)
    private String reportingNote = "";

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "decided_by_id")
    private Employee decidedBy;

    @Column(name = "decided_at")
    private Instant decidedAt;

    @Column(name = "decision_note", nullable = false, length = 1000)
    private String decisionNote = "";

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "leave_id")
    private EmployeeLeave leave;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    // ------------------------------------------------------------ getters and setters

    public Long getId() { return id; }
    public Employee getEmployee() { return employee; }
    public void setEmployee(Employee employee) { this.employee = employee; }
    public LocalDate getStartDate() { return startDate; }
    public void setStartDate(LocalDate startDate) { this.startDate = startDate; }
    public LocalDate getEndDate() { return endDate; }
    public void setEndDate(LocalDate endDate) { this.endDate = endDate; }
    public String getLeaveType() { return leaveType; }
    public void setLeaveType(String leaveType) { this.leaveType = leaveType; }
    /** For a weekly off: the Sunday of that week (Monday to Sunday), which becomes a working day. */
    public LocalDate getWorkingSunday() {
        return WEEKLY_OFF.equals(leaveType) && startDate != null
                ? startDate.with(java.time.temporal.TemporalAdjusters.nextOrSame(java.time.DayOfWeek.SUNDAY)) : null;
    }
    public String getHalfDay() { return halfDay; }
    public void setHalfDay(String halfDay) { this.halfDay = halfDay; }
    /** Leave days this request counts for: 0.5 for a half day. */
    public double amount() { return halfDay != null ? 0.5 : days; }
    public int getDays() { return days; }
    public void setDays(int days) { this.days = days; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Employee getApprover() { return approver; }
    public void setApprover(Employee approver) { this.approver = approver; }
    public Employee getHandover() { return handover; }
    public void setHandover(Employee handover) { this.handover = handover; }
    public Employee getReporting() { return reporting; }
    public void setReporting(Employee reporting) { this.reporting = reporting; }
    public String getReportingStatus() { return reportingStatus; }
    public void setReportingStatus(String reportingStatus) { this.reportingStatus = reportingStatus; }
    public Instant getReportingDecidedAt() { return reportingDecidedAt; }
    public void setReportingDecidedAt(Instant reportingDecidedAt) { this.reportingDecidedAt = reportingDecidedAt; }
    public String getReportingNote() { return reportingNote; }
    public void setReportingNote(String reportingNote) { this.reportingNote = reportingNote; }
    /** Waiting for the reporting person's answer. */
    public boolean waitsForReporting() { return PENDING.equals(status) && PENDING.equals(reportingStatus); }
    public Employee getDecidedBy() { return decidedBy; }
    public void setDecidedBy(Employee decidedBy) { this.decidedBy = decidedBy; }
    public Instant getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Instant decidedAt) { this.decidedAt = decidedAt; }
    public String getDecisionNote() { return decisionNote; }
    public void setDecisionNote(String decisionNote) { this.decisionNote = decisionNote; }
    public EmployeeLeave getLeave() { return leave; }
    public void setLeave(EmployeeLeave leave) { this.leave = leave; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
