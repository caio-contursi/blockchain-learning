package br.com.blocolab.service;

import br.com.blocolab.domain.AdaptiveQuestionEntity;
import br.com.blocolab.domain.AssessmentItemTelemetryEntity;
import br.com.blocolab.service.AiItemAdvisor.AnswerSignal;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.sun.net.httpserver.HttpExchange;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

class AiItemAdvisorTest {
    private final ObjectMapper json = new ObjectMapper();
    private HttpServer server;
    private URI modelBase;
    private final AtomicReference<JsonNode> payload = new AtomicReference<>();

    @BeforeEach
    void startProvider() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        modelBase = URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/v1beta/models/");
        server.start();
    }

    @AfterEach
    void stopProvider() {
        server.stop(0);
    }

    @Test
    void acceptsShortlistMemberAndSendsOnlyAnonymizedSignals() throws IOException {
        reply("hash-candidate-4");
        var telemetry = new AssessmentItemTelemetryEntity();
        telemetry.setSessionId(UUID.randomUUID());
        telemetry.setRunId(UUID.randomUUID());
        telemetry.setQuestionId("hidden-previous-item-id");
        telemetry.setConceptId("block");
        telemetry.setDifficultyLevel(2);
        telemetry.setCorrect(false);
        telemetry.setSelectedOption(1);
        telemetry.setResponseTimeMs(7_987);
        telemetry.setDetectedErrorTag("ZERO_NONCE_MYTH");
        var answers = IntStream.range(0, 12).mapToObj(i -> i == 0
                ? new AnswerSignal("chain", 5, true, null, "30s_or_more") : AnswerSignal.from(telemetry)).toList();

        var selection = shortlist();
        var decision = advisor("loopback-test-key").advise(selection, AbilityEstimator.estimateProfile(List.of()), answers);
        assertThat(decision.chosenBy()).isEqualTo("AI");
        assertThat(decision.chosenId()).isEqualTo("hash-candidate-4").isIn(decision.candidates());
        assertThat(decision.candidates()).hasSize(5);
        assertThat(decision.reason()).isEqualTo("Separation of distractors.");
        JsonNode wire = payload.get();
        assertThat(wire.size()).isEqualTo(3);
        assertThat(wire.path("topics").size()).isEqualTo(6);
        assertThat(wire.path("topics").path("hash").size()).isEqualTo(2);
        assertThat(wire.path("recentAnswers").size()).isEqualTo(10);
        assertThat(wire.path("recentAnswers").path(0)).isEqualTo(json.readTree("""
                {"topic":"block","level":2,"correct":false,
                 "misconceptionTag":"ZERO_NONCE_MYTH","responseTimeBucket":"5_to_15s"}
                """));
        assertThat(wire.path("candidates").size()).isEqualTo(5);
        assertThat(wire.path("candidates").path(0)).isEqualTo(json.readTree("""
                {"id":"hash-candidate-0","topic":"hash","level":3,
                 "misconceptionTags":["VARIABLE_LENGTH_MYTH"]}
                """));
        assertThat(wire.toString()).doesNotContain("hidden-previous-item-id", telemetry.getRunId().toString(),
                telemetry.getSessionId().toString(), "7987", "Private test prompt");
    }

    @Test
    void fallsBackForAnInvalidPickOrMissingKey() {
        reply("invented-id");
        var selection = shortlist();
        var prior = AbilityEstimator.estimateProfile(List.of());
        var noKey = advisor(" ").advise(selection, prior, List.of());
        assertThat(payload.get()).isNull();
        assertThat(noKey.chosenBy()).isEqualTo("STATS");
        assertThat(noKey.reason()).isEqualTo("advisor_disabled");
        var invalid = advisor("loopback-test-key").advise(selection, prior, List.of());
        assertThat(invalid.chosenId()).isEqualTo(selection.defaultPick().getId());
        assertThat(invalid.chosenBy()).isEqualTo("STATS");
        assertThat(invalid.reason()).isEqualTo("advisor_invalid_choice");
    }

    @Test
    void fallsBackWhenTheProviderLeavesTheBodyIncomplete() {
        var open = new AtomicReference<HttpExchange>();
        server.createContext("/v1beta/models/", exchange -> {
            open.set(exchange);
            exchange.sendResponseHeaders(200, 0);
            exchange.getResponseBody().flush();
        });
        try {
            var advisor = new AiItemAdvisor(new GeminiJsonClient(
                    "loopback-test-key", "test-model", json, modelBase, Duration.ofMillis(250)));
            var selection = shortlist();
            var decision = advisor.advise(selection, AbilityEstimator.estimateProfile(List.of()), List.of());
            assertThat(decision.chosenBy()).isEqualTo("STATS");
            assertThat(decision.chosenId()).isEqualTo(selection.defaultPick().getId());
            assertThat(decision.reason()).isEqualTo("advisor_unavailable");
            assertThat(decision.latencyMs()).isBetween(200L, 2_000L);
        } finally {
            if (open.get() != null) open.get().close();
        }
    }

    private AiItemAdvisor advisor(String key) {
        return new AiItemAdvisor(new GeminiJsonClient(key, "test-model", json, modelBase, Duration.ofSeconds(2)));
    }

    private NextItemSelector.Selection shortlist() {
        List<AdaptiveQuestionEntity> candidates = IntStream.range(0, 5).mapToObj(i -> {
            var item = new AdaptiveQuestionEntity();
            ReflectionTestUtils.setField(item, "id", "hash-candidate-" + i);
            ReflectionTestUtils.setField(item, "conceptId", "hash");
            ReflectionTestUtils.setField(item, "difficultyLevel", 3);
            ReflectionTestUtils.setField(item, "errorTag0", "VARIABLE_LENGTH_MYTH");
            ReflectionTestUtils.setField(item, "prompt", "Private test prompt");
            return item;
        }).toList();
        return new NextItemSelector.Selection("hash", candidates, candidates.getFirst());
    }

    private void reply(String chosenId) {
        server.createContext("/v1beta/models/", exchange -> {
            try (exchange) {
                JsonNode request = json.readTree(exchange.getRequestBody());
                payload.set(json.readTree(request.path("contents").path(0).path("parts").path(0).path("text").asText()));
                String choice = json.writeValueAsString(Map.of("chosenId", chosenId, "reason", "Separation of distractors."));
                byte[] body = json.writeValueAsString(Map.of("candidates", List.of(
                        Map.of("finishReason", "STOP", "content", Map.of("parts", List.of(Map.of("text", choice)))))))
                        .getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(200, body.length);
                exchange.getResponseBody().write(body);
            }
        });
    }
}
