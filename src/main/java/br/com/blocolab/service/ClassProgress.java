package br.com.blocolab.service;

import java.util.Map;
import java.util.UUID;

/**
 * Source of the "finished class" facts. Goal 15 (server-saved Finish class, table from #103) provides the real
 * implementation as a Spring bean. Until a bean exists, the admin report shows zero for every class and the
 * class tests refuse to start.
 */
public interface ClassProgress {
    /** Number of distinct learners who finished each class, keyed by lab class id (lesson1, hash, ...). */
    Map<String, Long> finishedLearnersByClass();

    /** Whether this account has pressed Finish on the class, which unlocks its test. */
    boolean isFinished(UUID userId, String labClass);
}
