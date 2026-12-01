package br.com.blocolab.service;

import br.com.blocolab.domain.ConceptEntity;
import br.com.blocolab.domain.QuestionEntity;
import br.com.blocolab.dto.ApiDtos.EvidenceItemDto;
import br.com.blocolab.dto.ApiDtos.RecommendationDto;
import br.com.blocolab.dto.ApiDtos.ScoreDto;
import org.springframework.stereotype.Service;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class PedagogicalRecommendationService {

    public ScoreDto scoreQuestions(List<QuestionEntity> questions, Map<String, Integer> answers) {
        int total = questions.size();
        int correct = 0;
        for (QuestionEntity question : questions) {
            Integer answer = answers.get(question.getId());
            if (answer != null && answer == question.getCorrectIndex()) {
                correct++;
            }
        }
        int percent = total > 0 ? Math.round((correct * 100.0f) / total) : 0;
        return new ScoreDto(correct, total, percent);
    }

    public RecentPerformance getRecentPerformance(String conceptId, List<EvidenceItemDto> evidence) {
        Set<String> seen = new HashSet<>();
        int correct = 0;

        for (int index = evidence.size() - 1; index >= 0 && seen.size() < 5; index--) {
            EvidenceItemDto answer = evidence.get(index);
            if (!conceptId.equals(answer.concept()) || seen.contains(answer.id())) {
                continue;
            }
            seen.add(answer.id());
            if (answer.correct()) {
                correct++;
            }
        }

        int count = seen.size();
        Integer percent = count > 0 ? Math.round((correct * 100.0f) / count) : null;
        return new RecentPerformance(count, percent);
    }

    public boolean meetsAdvanceRule(RecentPerformance stats) {
        return stats.count() >= 3 && stats.percent() != null && stats.percent() >= 80;
    }

    public RecommendationDto recommend(
            String conceptId,
            List<ConceptEntity> orderedConcepts,
            List<EvidenceItemDto> evidence
    ) {
        int index = -1;
        for (int i = 0; i < orderedConcepts.size(); i++) {
            if (orderedConcepts.get(i).getId().equals(conceptId)) {
                index = i;
                break;
            }
        }
        if (index < 0) {
            throw new IllegalArgumentException("Conceito inválido: " + conceptId);
        }

        ConceptEntity concept = orderedConcepts.get(index);
        RecentPerformance stats = getRecentPerformance(conceptId, evidence);
        int count = stats.count();
        Integer percent = stats.percent();

        if (count == 0) {
            return new RecommendationDto(
                    conceptId,
                    0,
                    null,
                    "practice",
                    "Experimente a atividade de " + concept.getTitle() + " e responda a um desafio para receber uma recomendação."
            );
        }

        if (percent < 50) {
            return new RecommendationDto(
                    conceptId,
                    count,
                    percent,
                    "review",
                    "Você acertou " + percent + "% das respostas recentes em " + concept.getTitle() + ". Reveja o experimento e observe o que muda."
            );
        }

        if (percent < 80) {
            return new RecommendationDto(
                    conceptId,
                    count,
                    percent,
                    "practice",
                    "Você acertou " + percent + "% das respostas recentes em " + concept.getTitle() + ". Use novos dados no experimento e tente outro desafio."
            );
        }

        if (!meetsAdvanceRule(stats)) {
            String items = count == 1 ? "1 questão recente" : count + " questões recentes";
            return new RecommendationDto(
                    conceptId,
                    count,
                    percent,
                    "practice",
                    "Você teve " + percent + "% de acerto em " + items + ". Responda a pelo menos três questões diferentes para receber uma sugestão de avanço."
            );
        }

        List<String> orderedPrerequisites = orderedConcepts.stream()
                .map(ConceptEntity::getId)
                .filter(id -> concept.getPrerequisiteIds().contains(id))
                .toList();

        for (String prereqId : orderedPrerequisites) {
            if (!meetsAdvanceRule(getRecentPerformance(prereqId, evidence))) {
                ConceptEntity prerequisite = orderedConcepts.stream()
                        .filter(c -> c.getId().equals(prereqId))
                        .findFirst()
                        .orElseThrow();
                return new RecommendationDto(
                        prereqId,
                        count,
                        percent,
                        "review",
                        "Você teve " + percent + "% de acerto em " + concept.getTitle() + ". Revise "
                                + prerequisite.getTitle()
                                + ", um pré-requisito que precisa de 80% de acerto em pelo menos três questões recentes diferentes."
                );
            }
        }

        ConceptEntity next = (index + 1 < orderedConcepts.size()) ? orderedConcepts.get(index + 1) : null;
        String destination = next != null
                ? "Você pode seguir para " + next.getTitle() + "."
                : "Você pode seguir para o teste final.";
        String target = next != null ? next.getId() : conceptId;

        return new RecommendationDto(
                target,
                count,
                percent,
                "advance",
                "Você teve " + percent + "% de acerto em " + count + " questões recentes. " + destination
        );
    }

    public record RecentPerformance(int count, Integer percent) {
    }
}
