package br.com.blocolab.repository;

import br.com.blocolab.domain.AdaptiveQuestionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AdaptiveQuestionRepository extends JpaRepository<AdaptiveQuestionEntity, String> {
    List<AdaptiveQuestionEntity> findByDiagnosticTrueOrderByConceptIdAsc();
    List<AdaptiveQuestionEntity> findByConceptIdOrderByDifficultyLevelAsc(String conceptId);
    List<AdaptiveQuestionEntity> findAllByOrderByDifficultyLevelAscConceptIdAsc();
    List<AdaptiveQuestionEntity> findByStatus(String status);
    /** Items of the general bank (diagnostic and level progression); excludes the per-class test items. */
    List<AdaptiveQuestionEntity> findByStatusAndClassTestFalse(String status);
    List<AdaptiveQuestionEntity> findByClassTestFalseOrderByDifficultyLevelAscConceptIdAsc();
    /** Items written for one class test (lab_class), most recent bank for that class. */
    List<AdaptiveQuestionEntity> findByLabClassAndClassTestTrueAndStatus(String labClass, String status);
}
