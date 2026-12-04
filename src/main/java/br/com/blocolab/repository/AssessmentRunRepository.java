package br.com.blocolab.repository;

import br.com.blocolab.domain.AssessmentRunEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AssessmentRunRepository extends JpaRepository<AssessmentRunEntity, UUID> {
    List<AssessmentRunEntity> findBySessionIdOrderByCreatedAtDesc(UUID sessionId);
    Optional<AssessmentRunEntity> findFirstBySessionIdAndAssessmentTypeOrderByCreatedAtDesc(UUID sessionId, String assessmentType);
    Optional<AssessmentRunEntity> findFirstBySessionIdAndAssessmentTypeAndFocusConceptOrderByCreatedAtDesc(
            UUID sessionId, String assessmentType, String focusConcept);
    void deleteBySessionId(UUID sessionId);
}
