package br.com.blocolab.repository;

import br.com.blocolab.domain.LabMissionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LabMissionRepository extends JpaRepository<LabMissionEntity, String> {
    List<LabMissionEntity> findAllByOrderByConceptIdAscMissionOrderAsc();
    List<LabMissionEntity> findByConceptIdOrderByMissionOrderAsc(String conceptId);
}
