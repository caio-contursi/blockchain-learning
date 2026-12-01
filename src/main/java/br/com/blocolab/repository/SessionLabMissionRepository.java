package br.com.blocolab.repository;

import br.com.blocolab.domain.SessionLabMissionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SessionLabMissionRepository extends JpaRepository<SessionLabMissionEntity, Long> {
    List<SessionLabMissionEntity> findBySessionId(UUID sessionId);
    Optional<SessionLabMissionEntity> findBySessionIdAndMissionId(UUID sessionId, String missionId);
    void deleteBySessionId(UUID sessionId);
}
