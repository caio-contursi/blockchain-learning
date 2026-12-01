package br.com.blocolab.repository;

import br.com.blocolab.domain.SessionPerceptionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface SessionPerceptionRepository extends JpaRepository<SessionPerceptionEntity, UUID> {
    void deleteBySessionId(UUID sessionId);
}
