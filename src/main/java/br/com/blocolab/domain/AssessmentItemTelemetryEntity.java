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
@Table(name = "assessment_item_telemetry")
public class AssessmentItemTelemetryEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "run_id", nullable = false)
    private UUID runId;

    @Column(name = "session_id", nullable = false)
    private UUID sessionId;

    @Column(name = "question_id", nullable = false, length = 80)
    private String questionId;

    @Column(name = "concept_id", nullable = false, length = 32)
    private String conceptId;

    @Column(name = "difficulty_level", nullable = false)
    private int difficultyLevel;

    @Column(name = "selected_option", nullable = false)
    private int selectedOption;

    @Column(name = "correct_index", nullable = false)
    private int correctIndex;

    @Column(name = "is_correct", nullable = false)
    private boolean correct;

    @Column(name = "response_time_ms", nullable = false)
    private long responseTimeMs;

    @Column(name = "option_switches", nullable = false)
    private int optionSwitches;

    @Column(name = "confidence_level", nullable = false, length = 16)
    private String confidenceLevel;

    @Column(name = "detected_error_tag", length = 64)
    private String detectedErrorTag;

    @Column(name = "behavior_flag", nullable = false, length = 48)
    private String behaviorFlag;

    @Column(name = "theta_before", nullable = false)
    private double thetaBefore;

    @Column(name = "theta_after", nullable = false)
    private double thetaAfter;

    @Column(name = "mastery_after", nullable = false)
    private double masteryAfter;

    @Column(name = "answered_at", nullable = false)
    private Instant answeredAt;

    public AssessmentItemTelemetryEntity() {
    }

    public Long getId() {
        return id;
    }

    public UUID getRunId() {
        return runId;
    }

    public void setRunId(UUID runId) {
        this.runId = runId;
    }

    public UUID getSessionId() {
        return sessionId;
    }

    public void setSessionId(UUID sessionId) {
        this.sessionId = sessionId;
    }

    public String getQuestionId() {
        return questionId;
    }

    public void setQuestionId(String questionId) {
        this.questionId = questionId;
    }

    public String getConceptId() {
        return conceptId;
    }

    public void setConceptId(String conceptId) {
        this.conceptId = conceptId;
    }

    public int getDifficultyLevel() {
        return difficultyLevel;
    }

    public void setDifficultyLevel(int difficultyLevel) {
        this.difficultyLevel = difficultyLevel;
    }

    public int getSelectedOption() {
        return selectedOption;
    }

    public void setSelectedOption(int selectedOption) {
        this.selectedOption = selectedOption;
    }

    public int getCorrectIndex() {
        return correctIndex;
    }

    public void setCorrectIndex(int correctIndex) {
        this.correctIndex = correctIndex;
    }

    public boolean isCorrect() {
        return correct;
    }

    public void setCorrect(boolean correct) {
        this.correct = correct;
    }

    public long getResponseTimeMs() {
        return responseTimeMs;
    }

    public void setResponseTimeMs(long responseTimeMs) {
        this.responseTimeMs = responseTimeMs;
    }

    public int getOptionSwitches() {
        return optionSwitches;
    }

    public void setOptionSwitches(int optionSwitches) {
        this.optionSwitches = optionSwitches;
    }

    public String getConfidenceLevel() {
        return confidenceLevel;
    }

    public void setConfidenceLevel(String confidenceLevel) {
        this.confidenceLevel = confidenceLevel;
    }

    public String getDetectedErrorTag() {
        return detectedErrorTag;
    }

    public void setDetectedErrorTag(String detectedErrorTag) {
        this.detectedErrorTag = detectedErrorTag;
    }

    public String getBehaviorFlag() {
        return behaviorFlag;
    }

    public void setBehaviorFlag(String behaviorFlag) {
        this.behaviorFlag = behaviorFlag;
    }

    public double getThetaBefore() {
        return thetaBefore;
    }

    public void setThetaBefore(double thetaBefore) {
        this.thetaBefore = thetaBefore;
    }

    public double getThetaAfter() {
        return thetaAfter;
    }

    public void setThetaAfter(double thetaAfter) {
        this.thetaAfter = thetaAfter;
    }

    public double getMasteryAfter() {
        return masteryAfter;
    }

    public void setMasteryAfter(double masteryAfter) {
        this.masteryAfter = masteryAfter;
    }

    public Instant getAnsweredAt() {
        return answeredAt;
    }

    public void setAnsweredAt(Instant answeredAt) {
        this.answeredAt = answeredAt;
    }
}
