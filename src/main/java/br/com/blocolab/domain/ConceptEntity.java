package br.com.blocolab.domain;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;

import java.util.LinkedHashSet;
import java.util.Set;

@Entity
@Table(name = "concepts")
public class ConceptEntity {

    @Id
    @Column(length = 32)
    private String id;

    @Column(nullable = false, length = 100)
    private String title;

    @Column(name = "activity_title", nullable = false, length = 120)
    private String activityTitle;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(name = "card_summary", nullable = false, columnDefinition = "TEXT")
    private String cardSummary;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String detail;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String goal;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "concept_prerequisites", joinColumns = @JoinColumn(name = "concept_id"))
    @Column(name = "prerequisite_id", length = 32, nullable = false)
    private Set<String> prerequisiteIds = new LinkedHashSet<>();

    public ConceptEntity() {
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getActivityTitle() {
        return activityTitle;
    }

    public void setActivityTitle(String activityTitle) {
        this.activityTitle = activityTitle;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getCardSummary() {
        return cardSummary;
    }

    public void setCardSummary(String cardSummary) {
        this.cardSummary = cardSummary;
    }

    public String getDetail() {
        return detail;
    }

    public void setDetail(String detail) {
        this.detail = detail;
    }

    public String getGoal() {
        return goal;
    }

    public void setGoal(String goal) {
        this.goal = goal;
    }

    public int getDisplayOrder() {
        return displayOrder;
    }

    public void setDisplayOrder(int displayOrder) {
        this.displayOrder = displayOrder;
    }

    public Set<String> getPrerequisiteIds() {
        return prerequisiteIds;
    }

    public void setPrerequisiteIds(Set<String> prerequisiteIds) {
        this.prerequisiteIds = prerequisiteIds;
    }
}
