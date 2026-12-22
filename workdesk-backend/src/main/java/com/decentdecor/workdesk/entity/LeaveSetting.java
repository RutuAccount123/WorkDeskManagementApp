package com.decentdecor.workdesk.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * Table: leave_setting. One row (id 1): the person who receives and decides every leave request, and the leave policy
 * for everyone (paid leave starts paidAfterMonths after joining, then paidPerMonth each month).
 */
@Entity
@Table(name = "leave_setting")
public class LeaveSetting {
    public static final short ID = 1;

    @Id
    private Short id = ID;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approver_id")
    private Employee approver;

    @Column(name = "paid_after_months", nullable = false)
    private short paidAfterMonths = 6;

    @Column(name = "paid_per_month", nullable = false)
    private short paidPerMonth = 1;

    public Short getId() { return id; }
    public short getPaidAfterMonths() { return paidAfterMonths; }
    public void setPaidAfterMonths(short paidAfterMonths) { this.paidAfterMonths = paidAfterMonths; }
    public short getPaidPerMonth() { return paidPerMonth; }
    public void setPaidPerMonth(short paidPerMonth) { this.paidPerMonth = paidPerMonth; }
    public Employee getApprover() { return approver; }
    public void setApprover(Employee approver) { this.approver = approver; }
}
