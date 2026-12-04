package br.com.blocolab.repository;

import br.com.blocolab.domain.ActivityLogEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.UUID;

public interface ActivityLogRepository extends JpaRepository<ActivityLogEntity, Long> {
    Slice<ActivityLogEntity> findByUserIdOrderByOccurredAtDescIdDesc(UUID userId, Pageable pageable);

    @Modifying
    @Query("delete from ActivityLogEntity entry where entry.occurredAt < :cutoff")
    int purgeBefore(Instant cutoff);
}
