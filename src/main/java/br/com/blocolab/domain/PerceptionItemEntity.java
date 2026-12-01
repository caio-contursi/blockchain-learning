package br.com.blocolab.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "perception_items")
public class PerceptionItemEntity {

    @Id
    @Column(length = 32)
    private String id;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String label;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    public PerceptionItemEntity() {
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public int getDisplayOrder() {
        return displayOrder;
    }

    public void setDisplayOrder(int displayOrder) {
        this.displayOrder = displayOrder;
    }
}
