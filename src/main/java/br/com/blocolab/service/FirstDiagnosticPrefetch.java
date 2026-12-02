package br.com.blocolab.service;

import br.com.blocolab.service.AiItemAdvisor.Decision;
import jakarta.annotation.PreDestroy;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.function.BiFunction;
import java.util.function.Supplier;

@Component
final class FirstDiagnosticPrefetch {
    private static final long TTL_NANOS = Duration.ofMinutes(2).toNanos();
    private static final int MAX_RUNS = 128;

    private final Map<UUID, Entry> entries = new LinkedHashMap<>();
    private final ThreadPoolExecutor workers = new ThreadPoolExecutor(2, 2, 0L, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(32), Thread.ofPlatform().daemon().name("diagnostic-prefetch-", 0).factory());

    synchronized <T> void schedule(UUID runId, String currentQuestionId, Supplier<T> load,
                                   BiFunction<T, Boolean, Decision> compute) {
        long now = System.nanoTime();
        entries.values().removeIf(entry -> expired(entry, now));
        Entry existing = entries.get(runId);
        if (existing != null && existing.questionId().equals(currentQuestionId)
                && (!existing.correct().isCompletedExceptionally() || !existing.incorrect().isCompletedExceptionally())) return;
        entries.remove(runId);

        try {
            var input = CompletableFuture.supplyAsync(load, workers);
            var correct = input.thenApplyAsync(data -> compute.apply(data, true), workers);
            var incorrect = input.thenApplyAsync(data -> compute.apply(data, false), workers);
            if (entries.size() == MAX_RUNS) entries.remove(entries.keySet().iterator().next());
            entries.put(runId, new Entry(currentQuestionId, now, correct, incorrect));
        } catch (RejectedExecutionException ignored) {
            // Busy workers leave this answer on the ordinary synchronous path.
        }
    }

    synchronized Optional<Decision> take(UUID runId, String currentQuestionId, boolean correct) {
        Entry entry = entries.get(runId);
        if (entry == null || !entry.questionId().equals(currentQuestionId)) return Optional.empty();
        entries.remove(runId);
        CompletableFuture<Decision> result = correct ? entry.correct() : entry.incorrect();
        (correct ? entry.incorrect() : entry.correct()).cancel(false);
        try {
            return expired(entry, System.nanoTime()) ? Optional.empty() : Optional.ofNullable(result.getNow(null));
        } catch (CompletionException ignored) {
            return Optional.empty();
        } finally {
            result.cancel(false);
        }
    }

    private static boolean expired(Entry entry, long now) {
        return now - entry.createdAt() >= TTL_NANOS;
    }

    @PreDestroy
    synchronized void close() {
        entries.clear();
        workers.shutdownNow();
    }

    private record Entry(String questionId, long createdAt,
                         CompletableFuture<Decision> correct, CompletableFuture<Decision> incorrect) {}
}
