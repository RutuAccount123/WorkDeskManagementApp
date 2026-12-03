package com.decentdecor.workdesk.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import com.decentdecor.workdesk.entity.json.PolicyCriterion;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Table: policy. A company insurance policy. Stands on its own: no links to other tables. */
@Entity
@Table(name = "policy")
public class Policy {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "policy_name", nullable = false, length = 200)
    private String policyName;

    /** The "Policy Id" printed on the policy. */
    @Column(name = "policy_number", nullable = false, length = 100)
    private String policyNumber = "";

    @Column(name = "branch", nullable = false, length = 160)
    private String branch = "";

    @Column(name = "start_date")
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    /** Premium for one year. */
    @Column(name = "annual_amount", precision = 14, scale = 2)
    private BigDecimal annualAmount;

    /** How many people the policy covers. */
    @Column(name = "people_count")
    private Integer peopleCount;

    @Column(name = "sum_insured", precision = 16, scale = 2)
    private BigDecimal sumInsured;

    @Column(name = "holder_company", nullable = false, length = 200)
    private String holderCompany = "";

    @Column(name = "holder_name", nullable = false, length = 160)
    private String holderName = "";

    @Column(name = "status", nullable = false, length = 40)
    private String status = "";

    /** Who else gets this policy's reminder emails (comma separated), besides the people in the settings. */
    @Column(name = "reminder_emails", nullable = false, length = 1000)
    private String reminderEmails = "";

    /** The end date the reminders below are for; a new end date starts the reminders again. */
    @Column(name = "reminded_end_date")
    private LocalDate remindedEndDate;

    /** The closest "days before" reminder already sent (e.g. 15 after the 30 and 15 day ones). */
    @Column(name = "reminded_days")
    private Integer remindedDays;

    @Column(name = "expired_notified", nullable = false)
    private boolean expiredNotified;

    /** Eligibility checklist shown on the share link. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "criteria", nullable = false)
    private List<PolicyCriterion> criteria = new ArrayList<>();

    /** Secret part of the share link (/p/{token}); null = sharing is off. */
    @Column(name = "join_token", length = 64, unique = true)
    private String joinToken;

    /** For employees (My policies): who it applies to, in one line, e.g. "Applicable after 3 months of joining". */
    @Column(name = "eligibility_note", nullable = false, length = 300)
    private String eligibilityNote = "";

    /** For employees: the benefits, one per line. */
    @Column(name = "benefits", nullable = false, length = 4000)
    private String benefits = "";

    /** For employees: when to use the policy, one per line. */
    @Column(name = "when_to_use", nullable = false, length = 4000)
    private String whenToUse = "";

    /** The member list's columns (besides Name), in order, e.g. ["Phone", "Relation", "Date of birth"]. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "member_columns", nullable = false)
    private List<String> memberColumns = new ArrayList<>(List.of("Phone", "Note"));

    /** How to claim: the steps, in order. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "claim_steps", nullable = false)
    private List<String> claimSteps = new ArrayList<>();

    /** How to claim: the documents needed. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "claim_documents", nullable = false)
    private List<String> claimDocuments = new ArrayList<>();

    /** The insurer's own claim PDF, if uploaded. */
    @Column(name = "claim_pdf_name", length = 200)
    private String claimPdfName;

    @jakarta.persistence.Basic(fetch = jakarta.persistence.FetchType.LAZY)
    @Column(name = "claim_pdf")
    private byte[] claimPdf;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    // ------------------------------------------------------------ getters and setters

    public Long getId() { return id; }

    public String getPolicyName() { return policyName; }
    public void setPolicyName(String policyName) { this.policyName = policyName; }

    public String getPolicyNumber() { return policyNumber; }
    public void setPolicyNumber(String policyNumber) { this.policyNumber = policyNumber; }

    public String getBranch() { return branch; }
    public void setBranch(String branch) { this.branch = branch; }

    public LocalDate getStartDate() { return startDate; }
    public void setStartDate(LocalDate startDate) { this.startDate = startDate; }

    public LocalDate getEndDate() { return endDate; }
    public void setEndDate(LocalDate endDate) { this.endDate = endDate; }

    public BigDecimal getAnnualAmount() { return annualAmount; }
    public void setAnnualAmount(BigDecimal annualAmount) { this.annualAmount = annualAmount; }

    public Integer getPeopleCount() { return peopleCount; }
    public void setPeopleCount(Integer peopleCount) { this.peopleCount = peopleCount; }

    public BigDecimal getSumInsured() { return sumInsured; }
    public void setSumInsured(BigDecimal sumInsured) { this.sumInsured = sumInsured; }

    public String getHolderCompany() { return holderCompany; }
    public void setHolderCompany(String holderCompany) { this.holderCompany = holderCompany; }

    public String getHolderName() { return holderName; }
    public void setHolderName(String holderName) { this.holderName = holderName; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getReminderEmails() { return reminderEmails; }
    public void setReminderEmails(String reminderEmails) { this.reminderEmails = reminderEmails; }

    public LocalDate getRemindedEndDate() { return remindedEndDate; }
    public void setRemindedEndDate(LocalDate remindedEndDate) { this.remindedEndDate = remindedEndDate; }

    public Integer getRemindedDays() { return remindedDays; }
    public void setRemindedDays(Integer remindedDays) { this.remindedDays = remindedDays; }

    public boolean isExpiredNotified() { return expiredNotified; }
    public void setExpiredNotified(boolean expiredNotified) { this.expiredNotified = expiredNotified; }

    public List<PolicyCriterion> getCriteria() { return criteria; }
    public void setCriteria(List<PolicyCriterion> criteria) { this.criteria = criteria; }

    public String getJoinToken() { return joinToken; }
    public void setJoinToken(String joinToken) { this.joinToken = joinToken; }

    public String getEligibilityNote() { return eligibilityNote; }
    public void setEligibilityNote(String eligibilityNote) { this.eligibilityNote = eligibilityNote; }

    public String getBenefits() { return benefits; }
    public void setBenefits(String benefits) { this.benefits = benefits; }

    public String getWhenToUse() { return whenToUse; }
    public void setWhenToUse(String whenToUse) { this.whenToUse = whenToUse; }

    public List<String> getMemberColumns() { return memberColumns; }
    public void setMemberColumns(List<String> memberColumns) { this.memberColumns = memberColumns; }

    public List<String> getClaimSteps() { return claimSteps; }
    public void setClaimSteps(List<String> claimSteps) { this.claimSteps = claimSteps; }

    public List<String> getClaimDocuments() { return claimDocuments; }
    public void setClaimDocuments(List<String> claimDocuments) { this.claimDocuments = claimDocuments; }

    public String getClaimPdfName() { return claimPdfName; }
    public void setClaimPdfName(String claimPdfName) { this.claimPdfName = claimPdfName; }

    public byte[] getClaimPdf() { return claimPdf; }
    public void setClaimPdf(byte[] claimPdf) { this.claimPdf = claimPdf; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
