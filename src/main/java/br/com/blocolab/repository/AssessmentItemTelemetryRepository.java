package br.com.blocolab.repository;

import br.com.blocolab.domain.AssessmentItemTelemetryEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AssessmentItemTelemetryRepository extends JpaRepository<AssessmentItemTelemetryEntity, Long> {
    List<AssessmentItemTelemetryEntity> findByRunIdOrderByIdAsc(UUID runId);
    List<AssessmentItemTelemetryEntity> findBySessionIdOrderByAnsweredAtDesc(UUID sessionId);
    List<AssessmentItemTelemetryEntity> findBySessionIdAndConceptId(UUID sessionId, String conceptId);
    Optional<AssessmentItemTelemetryEntity> findByRunIdAndQuestionId(UUID runId, String questionId);
    void deleteBySessionId(UUID sessionId);
}
