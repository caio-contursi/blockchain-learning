package br.com.blocolab.repository;

import br.com.blocolab.domain.SessionExperimentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SessionExperimentRepository extends JpaRepository<SessionExperimentEntity, Long> {
    List<SessionExperimentEntity> findBySessionId(UUID sessionId);
    Optional<SessionExperimentEntity> findBySessionIdAndConceptId(UUID sessionId, String conceptId);
    void deleteBySessionId(UUID sessionId);
}
