package br.com.blocolab.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"blocolab.jwt.secret=test-only-secret-for-blocklab-jwt-checks", "GEMINI_API_KEY=",
        "blocolab.rea.mine-per-minute=2", "blocolab.rea.other-per-minute=3"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ReaRateLimitFilterTest {
    private static final String MINE = "{\"blockNumber\":1,\"data\":\"BlockLab\",\"difficulty\":1}";
    private static final String HASH = "{\"text\":\"BlockLab\"}";

    @Autowired
    private MockMvc mvc;

    private static RequestPostProcessor from(String address) {
        return request -> {
            request.setRemoteAddr(address);
            return request;
        };
    }

    // Covers: PLT-07
    @Test
    void miningOverTheBudgetGets429WhileHashingKeepsItsOwnBudget() throws Exception {
        String address = "198.51.100.7";
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/rea/block/mine").with(from(address))
                            .contentType(MediaType.APPLICATION_JSON).content(MINE))
                    .andExpect(status().isOk());
        }
        mvc.perform(post("/api/rea/block/mine").with(from(address))
                        .contentType(MediaType.APPLICATION_JSON).content(MINE))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "60"))
                .andExpect(jsonPath("$.code").value(ReaRateLimitFilter.CODE))
                .andExpect(jsonPath("$.title").value("Muitas requisições"));

        mvc.perform(post("/api/rea/hash").with(from(address))
                        .contentType(MediaType.APPLICATION_JSON).content(HASH))
                .andExpect(status().isOk());
        mvc.perform(get("/api/rea/block/default").with(from(address))).andExpect(status().isOk());
        mvc.perform(post("/api/rea/block/mine").with(from("198.51.100.8"))
                        .contentType(MediaType.APPLICATION_JSON).content(MINE))
                .andExpect(status().isOk());
    }

    // Covers: PLT-07
    @Test
    void hashingOverTheLooseBudgetGets429() throws Exception {
        String address = "198.51.100.9";
        for (int i = 0; i < 3; i++) {
            mvc.perform(post("/api/rea/hash").with(from(address))
                            .contentType(MediaType.APPLICATION_JSON).content(HASH))
                    .andExpect(status().isOk());
        }
        mvc.perform(post("/api/rea/hash").with(from(address))
                        .contentType(MediaType.APPLICATION_JSON).content(HASH))
                .andExpect(status().isTooManyRequests());
    }

    // Covers: PLT-07
    @Test
    void theBudgetRefillsAfterAMinuteAndTheKeyTableStaysBounded() {
        Instant start = Instant.parse("2026-12-10T00:00:00Z");
        ReaRateLimitFilter filter = new ReaRateLimitFilter(1, 1, new ObjectMapper(), Clock.systemUTC());
        assertThat(filter.allow("mine:a", 1, start)).isTrue();
        assertThat(filter.allow("mine:a", 1, start.plusSeconds(59))).isFalse();
        assertThat(filter.allow("mine:a", 1, start.plus(Duration.ofMinutes(1)))).isTrue();

        for (int i = 0; i < ReaRateLimitFilter.MAX_KEYS; i++) {
            filter.allow("other:" + i, 1, start);
        }
        assertThat(filter.allow("other:new", 1, start.plusSeconds(1))).isFalse();
        assertThat(filter.allow("other:new", 1, start.plusSeconds(61))).isTrue();
    }
}
