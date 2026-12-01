package br.com.blocolab.repository;

import br.com.blocolab.domain.ConceptEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ConceptRepository extends JpaRepository<ConceptEntity, String> {
    List<ConceptEntity> findAllByOrderByDisplayOrderAsc();
}
