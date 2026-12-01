package br.com.blocolab.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "lab_missions")
public class LabMissionEntity {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "concept_id", nullable = false, length = 32)
    private String conceptId;

    @Column(name = "mission_order", nullable = false)
    private int missionOrder;

    @Column(nullable = false, length = 140)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String instruction;

    @Column(name = "verification_rule", nullable = false, length = 64)
    private String verificationRule;

    public LabMissionEntity() {
    }

    public String getId() {
        return id;
    }

    public String getConceptId() {
        return conceptId;
    }

    public int getMissionOrder() {
        return missionOrder;
    }

    public String getTitle() {
        return title;
    }

    public String getInstruction() {
        return instruction;
    }

    public String getVerificationRule() {
        return verificationRule;
    }
}
