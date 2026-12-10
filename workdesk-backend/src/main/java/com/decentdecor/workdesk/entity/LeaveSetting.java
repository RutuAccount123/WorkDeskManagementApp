package com.decentdecor.workdesk.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** Table: leave_setting. One row (id 1): the person who receives and decides every leave request. */
@Entity
@Table(name = "leave_setting")
public class LeaveSetting {
    public static final short ID = 1;

    @Id
    private Short id = ID;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approver_id")
    private Employee approver;

    public Short getId() { return id; }
    public Employee getApprover() { return approver; }
    public void setApprover(Employee approver) { this.approver = approver; }
}
