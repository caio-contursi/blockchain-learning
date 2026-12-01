package br.com.blocolab.repository;

import br.com.blocolab.domain.SessionQuizAnswerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SessionQuizAnswerRepository extends JpaRepository<SessionQuizAnswerEntity, Long> {
    List<SessionQuizAnswerEntity> findBySessionId(UUID sessionId);
    Optional<SessionQuizAnswerEntity> findBySessionIdAndQuestionIdAndAssessmentType(
            UUID sessionId, String questionId, String assessmentType);
    void deleteBySessionId(UUID sessionId);
}
