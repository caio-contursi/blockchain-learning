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

    @Column(length = 160)
    private String email;

    @Column(name = "email_lower", unique = true, length = 160)
    private String emailLower;

    @Column(name = "display_name", length = 100)
    private String displayName;

    @Column(name = "password_hash", length = 120)
    private String passwordHash;

    @Column(name = "full_name", length = 100)
    private String fullName;

    @Column(length = 20)
    private String nickname;

    @Column(name = "nickname_lower", nullable = false, unique = true, length = 20)
    private String nicknameLower;

    @Column(name = "email_verified_at")
    private Instant emailVerifiedAt;

    @Column(name = "learner_session_id", nullable = false)
    private UUID learnerSessionId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "last_login_at")
    private Instant lastLoginAt;

    /** USER or DEV (V21). Admin is not stored: see AdminAccess. */
    @Column(nullable = false, length = 8)
    private String role = "USER";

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

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getNickname() {
        return nickname;
    }

    public void setNickname(String nickname) {
        this.nickname = nickname;
    }

    public String getNicknameLower() {
        return nicknameLower;
    }

    public void setNicknameLower(String nicknameLower) {
        this.nicknameLower = nicknameLower;
    }

    public Instant getEmailVerifiedAt() {
        return emailVerifiedAt;
    }

    public void setEmailVerifiedAt(Instant emailVerifiedAt) {
        this.emailVerifiedAt = emailVerifiedAt;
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

    public String getRole() {
        return role;
    }

    public void setRole(String role) {
        this.role = role;
    }
}
