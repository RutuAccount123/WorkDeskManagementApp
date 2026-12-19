package com.decentdecor.workdesk.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/** Table: achievement. An award (reward / appraisal) given to people or a team; shown on the Events wall. */
@Entity
@Table(name = "achievement")
public class Achievement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "title", nullable = false, length = 150)
    private String title;

    @Column(name = "badge", nullable = false, length = 20)
    private String badge;

    @Column(name = "message", nullable = false, length = 2000)
    private String message = "";

    /** The team (department) name when the award went to a whole team; null for people. */
    @Column(name = "team", length = 120)
    private String team;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "given_by_id")
    private Employee givenBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @OneToMany(mappedBy = "achievement", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id")
    private List<AchievementRecipient> recipients = new ArrayList<>();

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getBadge() { return badge; }
    public void setBadge(String badge) { this.badge = badge; }
    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }
    public String getTeam() { return team; }
    public void setTeam(String team) { this.team = team; }
    public Employee getGivenBy() { return givenBy; }
    public void setGivenBy(Employee givenBy) { this.givenBy = givenBy; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public List<AchievementRecipient> getRecipients() { return recipients; }
}
