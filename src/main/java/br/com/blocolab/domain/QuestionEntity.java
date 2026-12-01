package br.com.blocolab.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.util.List;

@Entity
@Table(name = "questions")
public class QuestionEntity {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 20)
    private String category;

    @Column(name = "concept_id", nullable = false, length = 32)
    private String conceptId;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String prompt;

    @Column(name = "option_0", nullable = false, columnDefinition = "TEXT")
    private String option0;

    @Column(name = "option_1", nullable = false, columnDefinition = "TEXT")
    private String option1;

    @Column(name = "option_2", nullable = false, columnDefinition = "TEXT")
    private String option2;

    @Column(name = "correct_index", nullable = false)
    private int correctIndex;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String explanation;

    @Column(name = "review_hint", nullable = false, columnDefinition = "TEXT")
    private String reviewHint;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    public QuestionEntity() {
    }

    public List<String> getOptions() {
        return List.of(option0, option1, option2);
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public String getConceptId() {
        return conceptId;
    }

    public void setConceptId(String conceptId) {
        this.conceptId = conceptId;
    }

    public String getPrompt() {
        return prompt;
    }

    public void setPrompt(String prompt) {
        this.prompt = prompt;
    }

    public String getOption0() {
        return option0;
    }

    public void setOption0(String option0) {
        this.option0 = option0;
    }

    public String getOption1() {
        return option1;
    }

    public void setOption1(String option1) {
        this.option1 = option1;
    }

    public String getOption2() {
        return option2;
    }

    public void setOption2(String option2) {
        this.option2 = option2;
    }

    public int getCorrectIndex() {
        return correctIndex;
    }

    public void setCorrectIndex(int correctIndex) {
        this.correctIndex = correctIndex;
    }

    public String getExplanation() {
        return explanation;
    }

    public void setExplanation(String explanation) {
        this.explanation = explanation;
    }

    public String getReviewHint() {
        return reviewHint;
    }

    public void setReviewHint(String reviewHint) {
        this.reviewHint = reviewHint;
    }

    public int getDisplayOrder() {
        return displayOrder;
    }

    public void setDisplayOrder(int displayOrder) {
        this.displayOrder = displayOrder;
    }
}
