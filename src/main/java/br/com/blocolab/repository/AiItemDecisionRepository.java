package br.com.blocolab.repository;

import br.com.blocolab.service.AiItemAdvisor.Decision;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public class AiItemDecisionRepository {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public AiItemDecisionRepository(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public void save(UUID runId, int position, Decision decision) {
        try {
            jdbc.update("""
                    insert into ai_item_decisions (run_id, position, candidates, chosen_id, chosen_by, reason, latency_ms)
                    values (?, ?, ?, ?, ?, ?, ?)
                    """, runId, position, json.writeValueAsString(decision.candidates()), decision.chosenId(),
                    decision.chosenBy(), decision.reason(), decision.latencyMs());
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Unable to serialize diagnostic shortlist", exception);
        }
    }
}
