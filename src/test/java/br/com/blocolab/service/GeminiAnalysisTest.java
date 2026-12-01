package br.com.blocolab.service;

import br.com.blocolab.service.AdaptiveAiAssessmentService.AnonymousAssessmentScores;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AssessmentNarrative;
import br.com.blocolab.service.AdaptiveAiAssessmentService.GeminiAnalysis;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeout;

class GeminiAnalysisTest {
    private static final AnonymousAssessmentScores SCORES = new AnonymousAssessmentScores(75, 2, 3);
    private static final String FAKE_KEY = "test-key-for-loopback";
    private final ObjectMapper json = new ObjectMapper();
    private HttpServer server;
    private URI modelBase;

    @BeforeEach
    void createProvider() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        modelBase = URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/v1beta/models/");
        server.start();
    }

    @AfterEach
    void stopProvider() {
        server.stop(0);
    }

    @Test
    void sendsOnlyAggregateScoresAndUsesTheConfiguredModelAndText() throws IOException {
        AtomicReference<ProviderRequest> captured = new AtomicReference<>();
        server.createContext("/v1beta/models/", exchange -> {
            try (exchange) {
                captured.set(new ProviderRequest(
                        exchange.getRequestMethod(),
                        exchange.getRequestURI(),
                        exchange.getRequestHeaders().getFirst("x-goog-api-key"),
                        exchange.getRequestHeaders().getFirst("Authorization"),
                        exchange.getRequestHeaders().getFirst("Cookie"),
                        new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)
                ));
                String translated = json.writeValueAsString(
                        new AssessmentNarrative("Você avançou de nível.", "You advanced a level."));
                var parts = List.of(Map.of("thought", true, "text", "Provider reasoning"), Map.of("text", translated));
                writeResponse(exchange, 200, json.writeValueAsString(Map.of(
                        "candidates", List.of(Map.of("finishReason", "STOP", "content", Map.of("parts", parts))))));
            }
        });

        GeminiAnalysis provider = new GeminiAnalysis(FAKE_KEY, "gemini-test-model", json, modelBase, Duration.ofSeconds(2));
        assertThat(provider.summarize(SCORES))
                .contains(new AssessmentNarrative("Você avançou de nível.", "You advanced a level."));

        ProviderRequest request = captured.get();
        assertThat(request.method()).isEqualTo("POST");
        assertThat(request.uri().toString()).isEqualTo("/v1beta/models/gemini-test-model:generateContent");
        assertThat(request.key()).isEqualTo(FAKE_KEY);
        assertThat(request.bearer()).isNull();
        assertThat(request.cookie()).isNull();
        JsonNode payload = json.readTree(request.body());
        assertThat(payload.size()).isEqualTo(3);
        assertThat(payload.path("systemInstruction").path("parts").path(0).path("text").asText())
                .startsWith("Escreva até três frases");
        assertThat(payload.path("generationConfig").path("responseMimeType").asText()).isEqualTo("application/json");
        JsonNode contents = payload.path("contents");
        assertThat(contents.size()).isEqualTo(1);
        JsonNode parts = contents.path(0).path("parts");
        assertThat(parts.size()).isEqualTo(1);
        assertThat(parts.path(0).size()).isEqualTo(1);
        assertThat(json.readTree(parts.path(0).path("text").asText()))
                .isEqualTo(json.readTree("""
                        {"scorePercent":75,"levelBefore":2,"levelAfter":3}
                        """));
    }

    @Test
    void skipsRequestsWithoutAKeyAndUsesTheDefaultModelForQuotaFailures() {
        AtomicReference<String> path = new AtomicReference<>();
        server.createContext("/v1beta/models/", exchange -> {
            try (exchange) {
                path.set(exchange.getRequestURI().getPath());
                writeResponse(exchange, 429, "{}");
            }
        });
        Duration timeout = Duration.ofSeconds(2);
        assertThat(new GeminiAnalysis(" ", "", json, modelBase, timeout).summarize(SCORES)).isEmpty();
        assertThat(path.get()).isNull();

        assertThat(new GeminiAnalysis(FAKE_KEY, "", json, modelBase, timeout).summarize(SCORES)).isEmpty();
        assertThat(path.get()).isEqualTo("/v1beta/models/gemini-2.5-flash:generateContent");
    }

    @Test
    void fallsBackWhenTheProviderStallsAfterSendingHeaders() {
        CountDownLatch releaseResponse = new CountDownLatch(1);
        server.createContext("/v1beta/models/", exchange -> {
            try (exchange) {
                exchange.sendResponseHeaders(200, 0);
                releaseResponse.await(5, TimeUnit.SECONDS);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            }
        });
        try {
            GeminiAnalysis provider = new GeminiAnalysis(FAKE_KEY, "", json, modelBase, Duration.ofMillis(150));
            assertTimeout(Duration.ofSeconds(3), () -> assertThat(provider.summarize(SCORES)).isEmpty());
        } finally {
            releaseResponse.countDown();
        }
    }

    private static void writeResponse(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        exchange.getResponseBody().write(bytes);
    }

    private record ProviderRequest(String method, URI uri, String key, String bearer, String cookie, String body) {}
}
