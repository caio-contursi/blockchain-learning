package br.com.blocolab.repository;

import br.com.blocolab.domain.LearnerSessionEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface LearnerSessionRepository extends JpaRepository<LearnerSessionEntity, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from LearnerSessionEntity s where s.id = :id")
    Optional<LearnerSessionEntity> lockById(@Param("id") UUID id);
}
