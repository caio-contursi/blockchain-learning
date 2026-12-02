package br.com.blocolab.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

final class GeminiJsonClient {
    static final URI MODEL_BASE = URI.create("https://generativelanguage.googleapis.com/v1beta/models/");
    private static final String DEFAULT_MODEL = "gemini-2.5-flash";

    private final String apiKey;
    private final ObjectMapper json;
    private final Duration timeout;
    private final URI endpoint;
    private final HttpClient httpClient;

    GeminiJsonClient(String apiKey, String model, ObjectMapper json, URI modelBase, Duration timeout) {
        this.apiKey = apiKey.strip();
        this.json = json;
        this.timeout = timeout;
        String selectedModel = model.isBlank() ? DEFAULT_MODEL : model.strip();
        this.endpoint = selectedModel.matches("[a-zA-Z0-9][a-zA-Z0-9._-]*")
                ? modelBase.resolve("./" + selectedModel + ":generateContent") : null;
        this.httpClient = this.apiKey.isEmpty() || endpoint == null
                ? null : HttpClient.newBuilder().connectTimeout(timeout).build();
    }

    boolean enabled() {
        return httpClient != null;
    }

    Optional<JsonNode> request(String instructions, Object anonymousPayload) {
        if (!enabled()) return Optional.empty();
        CompletableFuture<HttpResponse<String>> pending = null;
        try {
            Map<String, Object> body = Map.of(
                    "systemInstruction", Map.of("parts", List.of(Map.of("text", instructions))),
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", json.writeValueAsString(anonymousPayload))))),
                    "generationConfig", Map.of("responseMimeType", "application/json")
            );
            HttpRequest request = HttpRequest.newBuilder(endpoint)
                    .timeout(timeout)
                    .header("x-goog-api-key", apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                    .build();
            pending = httpClient.sendAsync(request, HttpResponse.BodyHandlers.ofString());
            HttpResponse<String> response = pending.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
            if (response.statusCode() != 200) return Optional.empty();

            JsonNode root = json.readTree(response.body());
            if (root == null) return Optional.empty();
            JsonNode candidate = root.path("candidates").path(0);
            if (!"STOP".equals(candidate.path("finishReason").asText("STOP"))) return Optional.empty();
            List<String> parts = new ArrayList<>();
            for (JsonNode part : candidate.path("content").path("parts")) {
                JsonNode text = part.path("text");
                if (text.isTextual() && !part.path("thought").asBoolean()) parts.add(text.asText().strip());
            }
            return Optional.ofNullable(json.readTree(String.join(" ", parts))).filter(JsonNode::isObject);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } catch (IOException | ExecutionException | TimeoutException | IllegalArgumentException ignored) {
            // Fall back without logging provider responses or configuration secrets.
        } finally {
            if (pending != null && !pending.isDone()) pending.cancel(true);
        }
        return Optional.empty();
    }
}
