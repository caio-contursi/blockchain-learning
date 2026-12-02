package br.com.blocolab.repository;

import br.com.blocolab.domain.AdaptiveQuestionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AdaptiveQuestionRepository extends JpaRepository<AdaptiveQuestionEntity, String> {
    List<AdaptiveQuestionEntity> findByDiagnosticTrueOrderByConceptIdAsc();
    List<AdaptiveQuestionEntity> findByConceptIdOrderByDifficultyLevelAsc(String conceptId);
    List<AdaptiveQuestionEntity> findAllByOrderByDifficultyLevelAscConceptIdAsc();
    List<AdaptiveQuestionEntity> findByStatus(String status);
}
