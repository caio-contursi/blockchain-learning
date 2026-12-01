package br.com.blocolab.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "learner_concept_mastery")
public class LearnerConceptMasteryEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "session_id", nullable = false)
    private UUID sessionId;

    @Column(name = "concept_id", nullable = false, length = 32)
    private String conceptId;

    @Column(nullable = false)
    private double theta = -0.5;

    @Column(name = "mastery_prob", nullable = false)
    private double masteryProb = 0.25;

    @Column(name = "unlocked_level", nullable = false)
    private int unlockedLevel = 1;

    @Column(name = "attempts_count", nullable = false)
    private int attemptsCount = 0;

    @Column(name = "correct_count", nullable = false)
    private int correctCount = 0;

    @Column(name = "avg_response_time_ms", nullable = false)
    private long avgResponseTimeMs = 0;

    @Column(name = "avg_option_switches", nullable = false)
    private double avgOptionSwitches = 0.0;

    @Column(name = "current_streak", nullable = false)
    private int currentStreak = 0;

    @Column(name = "dominant_error_tag", length = 64)
    private String dominantErrorTag;

    @Column(name = "last_behavior_profile", nullable = false, length = 48)
    private String lastBehaviorProfile = "EM_DIAGNOSTICO";

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public LearnerConceptMasteryEntity() {
    }

    public Long getId() {
        return id;
    }

    public UUID getSessionId() {
        return sessionId;
    }

    public void setSessionId(UUID sessionId) {
        this.sessionId = sessionId;
    }

    public String getConceptId() {
        return conceptId;
    }

    public void setConceptId(String conceptId) {
        this.conceptId = conceptId;
    }

    public double getTheta() {
        return theta;
    }

    public void setTheta(double theta) {
        this.theta = theta;
    }

    public double getMasteryProb() {
        return masteryProb;
    }

    public void setMasteryProb(double masteryProb) {
        this.masteryProb = masteryProb;
    }

    public int getUnlockedLevel() {
        return unlockedLevel;
    }

    public void setUnlockedLevel(int unlockedLevel) {
        this.unlockedLevel = unlockedLevel;
    }

    public int getAttemptsCount() {
        return attemptsCount;
    }

    public void setAttemptsCount(int attemptsCount) {
        this.attemptsCount = attemptsCount;
    }

    public int getCorrectCount() {
        return correctCount;
    }

    public void setCorrectCount(int correctCount) {
        this.correctCount = correctCount;
    }

    public long getAvgResponseTimeMs() {
        return avgResponseTimeMs;
    }

    public void setAvgResponseTimeMs(long avgResponseTimeMs) {
        this.avgResponseTimeMs = avgResponseTimeMs;
    }

    public double getAvgOptionSwitches() {
        return avgOptionSwitches;
    }

    public void setAvgOptionSwitches(double avgOptionSwitches) {
        this.avgOptionSwitches = avgOptionSwitches;
    }

    public int getCurrentStreak() {
        return currentStreak;
    }

    public void setCurrentStreak(int currentStreak) {
        this.currentStreak = currentStreak;
    }

    public String getDominantErrorTag() {
        return dominantErrorTag;
    }

    public void setDominantErrorTag(String dominantErrorTag) {
        this.dominantErrorTag = dominantErrorTag;
    }

    public String getLastBehaviorProfile() {
        return lastBehaviorProfile;
    }

    public void setLastBehaviorProfile(String lastBehaviorProfile) {
        this.lastBehaviorProfile = lastBehaviorProfile;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
