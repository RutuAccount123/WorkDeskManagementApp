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
 * Table: policy_reminder. One notice on the Policies page: a policy is due soon (BEFORE, daysBefore set)
 * or has expired (EXPIRED). emailStatus says what happened to its email.
 */
@Entity
@Table(name = "policy_reminder")
public class PolicyReminder {
    public static final String BEFORE = "BEFORE";
    public static final String EXPIRED = "EXPIRED";

    public static final String SENT = "SENT";
    public static final String FAILED = "FAILED";
    public static final String NOT_SET_UP = "NOT_SET_UP";
    public static final String NO_RECIPIENTS = "NO_RECIPIENTS";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "policy_id")
    private Policy policy;

    @Column(name = "kind", nullable = false, length = 10)
    private String kind;

    @Column(name = "days_before")
    private Integer daysBefore;

    @Column(name = "due_date", nullable = false)
    private LocalDate dueDate;

    @Column(name = "message", nullable = false, length = 600)
    private String message;

    @Column(name = "email_status", nullable = false, length = 20)
    private String emailStatus;

    @Column(name = "email_to", nullable = false, length = 2000)
    private String emailTo = "";

    @Column(name = "email_error", nullable = false, length = 500)
    private String emailError = "";

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "read_at")
    private Instant readAt;

    public Long getId() { return id; }

    public Policy getPolicy() { return policy; }
    public void setPolicy(Policy policy) { this.policy = policy; }

    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }

    public Integer getDaysBefore() { return daysBefore; }
    public void setDaysBefore(Integer daysBefore) { this.daysBefore = daysBefore; }

    public LocalDate getDueDate() { return dueDate; }
    public void setDueDate(LocalDate dueDate) { this.dueDate = dueDate; }

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }

    public String getEmailStatus() { return emailStatus; }
    public void setEmailStatus(String emailStatus) { this.emailStatus = emailStatus; }

    public String getEmailTo() { return emailTo; }
    public void setEmailTo(String emailTo) { this.emailTo = emailTo; }

    public String getEmailError() { return emailError; }
    public void setEmailError(String emailError) { this.emailError = emailError; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getReadAt() { return readAt; }
    public void setReadAt(Instant readAt) { this.readAt = readAt; }
}
