package br.com.blocolab.repository;

import br.com.blocolab.domain.QuestionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface QuestionRepository extends JpaRepository<QuestionEntity, String> {
    List<QuestionEntity> findByCategoryOrderByDisplayOrderAsc(String category);
}
