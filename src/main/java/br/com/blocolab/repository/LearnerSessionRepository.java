package br.com.blocolab.repository;

import br.com.blocolab.domain.LearnerSessionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface LearnerSessionRepository extends JpaRepository<LearnerSessionEntity, UUID> {
}
