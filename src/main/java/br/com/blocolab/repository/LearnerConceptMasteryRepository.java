package br.com.blocolab.repository;

import br.com.blocolab.domain.LearnerConceptMasteryEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LearnerConceptMasteryRepository extends JpaRepository<LearnerConceptMasteryEntity, Long> {
    List<LearnerConceptMasteryEntity> findBySessionId(UUID sessionId);
    Optional<LearnerConceptMasteryEntity> findBySessionIdAndConceptId(UUID sessionId, String conceptId);
    void deleteBySessionId(UUID sessionId);
}
