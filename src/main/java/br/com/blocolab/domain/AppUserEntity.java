package br.com.blocolab.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "app_users")
public class AppUserEntity {

    @Id
    private UUID id;

    @Column(nullable = false, length = 160)
    private String email;

    @Column(name = "email_lower", nullable = false, unique = true, length = 160)
    private String emailLower;

    @Column(name = "display_name", length = 100)
    private String displayName;

    @Column(name = "learner_session_id", nullable = false)
    private UUID learnerSessionId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "last_login_at")
    private Instant lastLoginAt;

    public AppUserEntity() {
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getEmailLower() {
        return emailLower;
    }

    public void setEmailLower(String emailLower) {
        this.emailLower = emailLower;
    }

    public String getDisplayName() {
        return displayName;
    }

    public void setDisplayName(String displayName) {
        this.displayName = displayName;
    }

    public UUID getLearnerSessionId() {
        return learnerSessionId;
    }

    public void setLearnerSessionId(UUID learnerSessionId) {
        this.learnerSessionId = learnerSessionId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getLastLoginAt() {
        return lastLoginAt;
    }

    public void setLastLoginAt(Instant lastLoginAt) {
        this.lastLoginAt = lastLoginAt;
    }
}
