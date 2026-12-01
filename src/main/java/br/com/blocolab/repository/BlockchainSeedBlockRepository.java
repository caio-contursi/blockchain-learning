package br.com.blocolab.repository;

import br.com.blocolab.domain.BlockchainSeedBlockEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BlockchainSeedBlockRepository extends JpaRepository<BlockchainSeedBlockEntity, Integer> {
    List<BlockchainSeedBlockEntity> findAllByOrderByBlockIndexAsc();
}
