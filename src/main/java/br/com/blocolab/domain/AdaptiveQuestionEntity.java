package br.com.blocolab.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.List;

@Entity
@Table(name = "adaptive_questions")
public class AdaptiveQuestionEntity {

    @Id
    @Column(length = 80)
    private String id;

    @Column(name = "concept_id", nullable = false, length = 32)
    private String conceptId;

    @Column(name = "difficulty_level", nullable = false)
    private int difficultyLevel;

    @Column(name = "discrimination_a", nullable = false)
    private double discriminationA;

    @Column(name = "difficulty_b", nullable = false)
    private double difficultyB;

    @Column(name = "guessing_c", nullable = false)
    private double guessingC;

    @Column(nullable = false, length = 12)
    private String status;

    @Column(name = "calibrated_at")
    private Instant calibratedAt;

    @Column(name = "is_diagnostic", nullable = false)
    private boolean diagnostic;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String prompt;

    @Column(name = "option_0", nullable = false, columnDefinition = "TEXT")
    private String option0;

    @Column(name = "option_1", nullable = false, columnDefinition = "TEXT")
    private String option1;

    @Column(name = "option_2", nullable = false, columnDefinition = "TEXT")
    private String option2;

    @Column(name = "option_3", nullable = false, columnDefinition = "TEXT")
    private String option3;

    @Column(name = "correct_index", nullable = false)
    private int correctIndex;

    @Column(name = "error_tag_0", length = 64)
    private String errorTag0;

    @Column(name = "error_tag_1", length = 64)
    private String errorTag1;

    @Column(name = "error_tag_2", length = 64)
    private String errorTag2;

    @Column(name = "error_tag_3", length = 64)
    private String errorTag3;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String explanation;

    @Column(name = "remediation_tip", nullable = false, columnDefinition = "TEXT")
    private String remediationTip;

    @Column(name = "prompt_en", columnDefinition = "TEXT")
    private String promptEn;

    @Column(name = "option_0_en", columnDefinition = "TEXT")
    private String option0En;

    @Column(name = "option_1_en", columnDefinition = "TEXT")
    private String option1En;

    @Column(name = "option_2_en", columnDefinition = "TEXT")
    private String option2En;

    @Column(name = "option_3_en", columnDefinition = "TEXT")
    private String option3En;

    @Column(name = "explanation_en", columnDefinition = "TEXT")
    private String explanationEn;

    @Column(name = "remediation_tip_en", columnDefinition = "TEXT")
    private String remediationTipEn;

    @Column(name = "lab_class", length = 16)
    private String labClass;

    @Column(name = "class_step", length = 40)
    private String classStep;

    @Column(name = "class_test", nullable = false)
    private boolean classTest;

    public AdaptiveQuestionEntity() {
    }

    public String getLabClass() {
        return labClass;
    }

    public String getClassStep() {
        return classStep;
    }

    public boolean isClassTest() {
        return classTest;
    }

    public List<String> getOptions() {
        return List.of(option0, option1, option2, option3);
    }

    public String getErrorTagForOption(int idx) {
        return switch (idx) {
            case 0 -> errorTag0;
            case 1 -> errorTag1;
            case 2 -> errorTag2;
            case 3 -> errorTag3;
            default -> null;
        };
    }

    public String getId() {
        return id;
    }

    public String getConceptId() {
        return conceptId;
    }

    public int getDifficultyLevel() {
        return difficultyLevel;
    }

    public double getDiscriminationA() {
        return discriminationA;
    }

    public double getDifficultyB() {
        return difficultyB;
    }

    public double getGuessingC() {
        return guessingC;
    }

    public String getStatus() {
        return status;
    }

    public Instant getCalibratedAt() {
        return calibratedAt;
    }

    public boolean isDiagnostic() {
        return diagnostic;
    }

    public String getPrompt() {
        return prompt;
    }

    public int getCorrectIndex() {
        return correctIndex;
    }

    public String getExplanation() {
        return explanation;
    }

    public String getRemediationTip() {
        return remediationTip;
    }

    public String getPromptEn() {
        return promptEn;
    }

    public List<String> getOptionsEn() {
        return option0En == null || option1En == null || option2En == null || option3En == null
                ? List.of() : List.of(option0En, option1En, option2En, option3En);
    }

    public String getExplanationEn() {
        return explanationEn;
    }

    public String getRemediationTipEn() {
        return remediationTipEn;
    }
}
