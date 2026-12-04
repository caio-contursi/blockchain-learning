package br.com.blocolab.service;

import br.com.blocolab.domain.AdaptiveQuestionEntity;
import br.com.blocolab.repository.AdaptiveQuestionRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {"GEMINI_API_KEY=", "blocolab.jwt.secret=test-only-secret-for-blocklab-jwt-checks"})
@ActiveProfiles("test")
class ClassItemSelectorTest {
    @Autowired private AdaptiveQuestionRepository bank;

    private List<AdaptiveQuestionEntity> pool(String labClass) {
        return bank.findByLabClassAndClassTestTrueAndStatus(labClass, "ACTIVE");
    }

    @Test
    void shouldGiveAnItemThatCarriesTheJustShownMisconceptionABonus() {
        var pool = pool("block");
        var item = pool.stream().filter(candidate -> candidate.getClassStep().equals("difficulty")).findFirst().orElseThrow();
        String tag = IntStream.range(0, 4).filter(option -> option != item.getCorrectIndex())
                .mapToObj(item::getErrorTagForOption).findFirst().orElseThrow();
        double plain = ClassItemSelector.score(item, Map.of(), Set.of());
        double probing = ClassItemSelector.score(item, Map.of(), Set.of(tag));
        assertThat(probing).isCloseTo(plain * 1.35, org.assertj.core.data.Offset.offset(1e-9));
        assertThat(ClassItemSelector.score(item, Map.of(), Set.of("NO_SUCH_TAG"))).isEqualTo(plain);
    }

    @Test
    void shouldNeverRepeatAQuestionAndStopAtFifteen() {
        var pool = pool("distributed");
        var served = new ArrayList<AdaptiveQuestionEntity>();
        var random = new Random(7);
        while (true) {
            var next = ClassItemSelector.select(pool, served, Map.of("distributed", 0.0), List.of(), random);
            if (next.isEmpty()) break;
            assertThat(served).doesNotContain(next.get().pick());
            served.add(next.get().pick());
        }
        assertThat(served).hasSize(ClassItemSelector.QUESTION_COUNT);
    }

    @Test
    void shouldSpreadTheQuestionsOverEveryStepOfTheClass() {
        for (String labClass : List.of("lesson1", "hash", "block", "chain", "distributed", "tokens", "coinbase")) {
            var pool = pool(labClass);
            var served = new ArrayList<AdaptiveQuestionEntity>();
            var random = new Random(3);
            while (served.size() < ClassItemSelector.QUESTION_COUNT) {
                served.add(ClassItemSelector.select(pool, served, Map.of(), List.of(), random).orElseThrow().pick());
            }
            var steps = pool.stream().map(AdaptiveQuestionEntity::getClassStep).distinct().toList();
            for (String step : steps) {
                long count = served.stream().filter(item -> item.getClassStep().equals(step)).count();
                assertThat(count).as(labClass + " step " + step).isGreaterThanOrEqualTo(
                        Math.min(2, pool.stream().filter(item -> item.getClassStep().equals(step)).count()));
            }
        }
    }
}
