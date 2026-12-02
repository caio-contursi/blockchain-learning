package br.com.blocolab.service;

import br.com.blocolab.domain.AdaptiveQuestionEntity;
import br.com.blocolab.domain.AssessmentItemTelemetryEntity;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

@Component
public class AiItemAdvisor {
    private static final String INSTRUCTIONS = """
            Select one question from the supplied candidates for a blockchain learning diagnostic.
            Choose an item that can distinguish a recent misconception or clarify an uncertain topic estimate.
            Use only the statistics provided. Do not infer personal details.
            Return JSON with exactly two strings: chosenId (one supplied candidate id) and reason (one short sentence).
            """;

    private final GeminiJsonClient client;

    @Autowired
    public AiItemAdvisor(@Value("${GEMINI_API_KEY:}") String apiKey,
                         @Value("${GEMINI_MODEL:}") String model, ObjectMapper json) {
        this(new GeminiJsonClient(apiKey, model, json, GeminiJsonClient.MODEL_BASE, Duration.ofSeconds(2)));
    }

    AiItemAdvisor(GeminiJsonClient client) {
        this.client = client;
    }

    Decision advise(NextItemSelector.Selection selection, AbilityEstimator.Profile profile, List<AnswerSignal> answers) {
        if (!client.enabled()) return statisticalPick(selection, "advisor_disabled");
        Map<String, AbilityEstimator.Estimate> topics = new LinkedHashMap<>();
        NextItemSelector.TOPICS.forEach(topic -> topics.put(topic, profile.forTopic(topic)));
        List<CandidateSignal> candidates = selection.candidates().stream().map(CandidateSignal::from).toList();
        List<String> ids = candidates.stream().map(CandidateSignal::id).toList();
        List<AnswerSignal> recent = answers.subList(Math.max(0, answers.size() - 10), answers.size());
        long start = System.nanoTime();
        Optional<JsonNode> response = client.request(INSTRUCTIONS, new AnonymousState(topics, recent, candidates));
        long elapsedMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
        if (response.isPresent()) {
            JsonNode result = response.get();
            String id = result.path("chosenId").asText("");
            String reason = result.path("reason").asText("").strip();
            if (result.path("chosenId").isTextual() && result.path("reason").isTextual()
                    && ids.contains(id) && !reason.isEmpty() && reason.length() <= 300) {
                return new Decision(ids, id, "AI", reason, elapsedMs);
            }
        }
        String reason = response.isEmpty() ? "advisor_unavailable" : "advisor_invalid_choice";
        return new Decision(ids, selection.defaultPick().getId(), "STATS", reason, elapsedMs);
    }

    static Decision statisticalPick(NextItemSelector.Selection selection, String reason) {
        return new Decision(selection.candidates().stream().map(AdaptiveQuestionEntity::getId).toList(),
                selection.defaultPick().getId(), "STATS", reason, 0);
    }

    public record Decision(List<String> candidates, String chosenId, String chosenBy, String reason, long latencyMs) {}

    record AnswerSignal(String topic, int level, boolean correct, String misconceptionTag, String responseTimeBucket) {
        static AnswerSignal from(AssessmentItemTelemetryEntity answer) {
            long ms = answer.getResponseTimeMs();
            String bucket = ms < 5_000 ? "under_5s" : ms < 15_000 ? "5_to_15s" : ms < 30_000 ? "15_to_30s" : "30s_or_more";
            return new AnswerSignal(answer.getConceptId(), answer.getDifficultyLevel(),
                    answer.isCorrect(), answer.getDetectedErrorTag(), bucket);
        }
    }

    private record CandidateSignal(String id, String topic, int level, List<String> misconceptionTags) {
        static CandidateSignal from(AdaptiveQuestionEntity item) {
            return new CandidateSignal(item.getId(), item.getConceptId(), item.getDifficultyLevel(), IntStream.range(0, 4)
                    .mapToObj(item::getErrorTagForOption).filter(Objects::nonNull).filter(tag -> !tag.isBlank()).distinct().toList());
        }
    }

    private record AnonymousState(Map<String, AbilityEstimator.Estimate> topics, List<AnswerSignal> recentAnswers,
                                  List<CandidateSignal> candidates) {}
}
