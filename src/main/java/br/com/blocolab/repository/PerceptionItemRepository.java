package br.com.blocolab.repository;

import br.com.blocolab.domain.PerceptionItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PerceptionItemRepository extends JpaRepository<PerceptionItemEntity, String> {
    List<PerceptionItemEntity> findAllByOrderByDisplayOrderAsc();
}
