package br.com.blocolab.repository;

import br.com.blocolab.domain.SessionChallengeAttemptEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SessionChallengeAttemptRepository extends JpaRepository<SessionChallengeAttemptEntity, Long> {
    List<SessionChallengeAttemptEntity> findBySessionIdOrderByAttemptedAtAscIdAsc(UUID sessionId);
    Optional<SessionChallengeAttemptEntity> findBySessionIdAndQuestionId(UUID sessionId, String questionId);
    void deleteBySessionId(UUID sessionId);
}
