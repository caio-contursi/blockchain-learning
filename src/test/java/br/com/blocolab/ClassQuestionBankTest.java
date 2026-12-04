package br.com.blocolab;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {"GEMINI_API_KEY=", "blocolab.jwt.secret=" + JwtServiceTest.TEST_SECRET})
@ActiveProfiles("test")
class ClassQuestionBankTest {

    private static final List<String> CLASSES =
            List.of("lesson1", "hash", "block", "chain", "distributed", "tokens", "coinbase");

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void shouldHoldAtLeastFifteenUsableQuestionsPerClassAndAboutAHundredInTotal() {
        for (String labClass : CLASSES) {
            Integer usable = jdbc.queryForObject("""
                    select count(*) from adaptive_questions
                    where lab_class = ? and class_test = true and status = 'ACTIVE'
                    """, Integer.class, labClass);
            assertThat(usable).as("usable questions for class " + labClass).isGreaterThanOrEqualTo(15);
        }
        assertThat(jdbc.queryForObject(
                "select count(*) from adaptive_questions where class_test = true", Integer.class))
                .isGreaterThanOrEqualTo(100);
    }

    @Test
    void shouldSpreadEveryClassOverAllFiveLevelsWithRealisticItemParameters() {
        for (String labClass : CLASSES) {
            List<Integer> levels = jdbc.queryForList("""
                    select distinct difficulty_level from adaptive_questions
                    where lab_class = ? and class_test = true
                    """, Integer.class, labClass);
            assertThat(levels).as("levels of " + labClass).containsExactlyInAnyOrder(1, 2, 3, 4, 5);
        }
        List<Map<String, Object>> bad = jdbc.queryForList("""
                select id from adaptive_questions where class_test = true
                and (discrimination_a < 0.5 or discrimination_a > 2.5 or difficulty_b < -3 or difficulty_b > 3
                     or guessing_c <> 0.25 or is_diagnostic = true)
                """);
        assertThat(bad).isEmpty();
    }

    @Test
    void shouldGiveEveryClassQuestionBothLanguagesFourOptionsAndAStepPointer() {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select id, prompt, option_0, option_1, option_2, option_3, explanation, remediation_tip,
                       prompt_en, option_0_en, option_1_en, option_2_en, option_3_en, explanation_en, remediation_tip_en,
                       correct_index, class_step, lab_class
                from adaptive_questions where class_test = true
                """);
        assertThat(rows).isNotEmpty();
        for (Map<String, Object> row : rows) {
            for (String column : List.of("prompt", "option_0", "option_1", "option_2", "option_3", "explanation",
                    "remediation_tip", "prompt_en", "option_0_en", "option_1_en", "option_2_en", "option_3_en",
                    "explanation_en", "remediation_tip_en", "class_step", "lab_class")) {
                assertThat(row.get(column)).as(row.get("id") + "." + column).isNotNull();
                assertThat(row.get(column).toString().strip()).as(row.get("id") + "." + column).isNotEmpty();
            }
            int correct = ((Number) row.get("correct_index")).intValue();
            assertThat(correct).isBetween(0, 3);
            Set<Object> options = Set.of(row.get("option_0"), row.get("option_1"), row.get("option_2"), row.get("option_3"));
            assertThat(options).as(row.get("id") + " has four different options").hasSize(4);
            Set<Object> english = Set.of(row.get("option_0_en"), row.get("option_1_en"), row.get("option_2_en"), row.get("option_3_en"));
            assertThat(english).as(row.get("id") + " has four different English options").hasSize(4);
        }
    }

    @Test
    void shouldTagEveryDistractorWithACatalogueMisconceptionAndNeverTheAnswer() {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select id, correct_index, error_tag_0, error_tag_1, error_tag_2, error_tag_3
                from adaptive_questions where class_test = true
                """);
        for (Map<String, Object> row : rows) {
            int correct = ((Number) row.get("correct_index")).intValue();
            for (int option = 0; option < 4; option++) {
                Object tag = row.get("error_tag_" + option);
                if (option == correct) {
                    assertThat(tag).as(row.get("id") + " answer option has no error tag").isNull();
                } else {
                    assertThat(tag).as(row.get("id") + " distractor " + option + " has an error tag").isNotNull();
                }
            }
        }
    }

    @Test
    void shouldSpreadTheCorrectAnswerAcrossAllFourPositionsInEveryClass() {
        for (String labClass : CLASSES) {
            int[] counts = new int[4];
            for (int correct : jdbc.queryForList(
                    "select correct_index from adaptive_questions where lab_class = ? and class_test = true",
                    Integer.class, labClass)) {
                counts[correct]++;
            }
            int total = counts[0] + counts[1] + counts[2] + counts[3];
            for (int position = 0; position < 4; position++) {
                assertThat(counts[position]).as(labClass + " answers in position " + position)
                        .isBetween(total / 4 - 1, total / 4 + 2);
            }
        }
    }

    @Test
    void shouldNotLetTheCorrectOptionBeTheLongestOneInMostItems() {
        for (String language : List.of("", "_en")) {
            int longest = 0;
            int total = 0;
            List<Map<String, Object>> rows = jdbc.queryForList(
                    "select * from adaptive_questions where class_test = true");
            for (Map<String, Object> row : rows) {
                int correct = ((Number) row.get("correct_index")).intValue();
                int answerLength = row.get("option_" + correct + language).toString().length();
                int longestOther = 0;
                for (int option = 0; option < 4; option++) {
                    if (option != correct) {
                        longestOther = Math.max(longestOther, row.get("option_" + option + language).toString().length());
                    }
                }
                total++;
                if (answerLength > longestOther) longest++;
            }
            assertThat(longest * 100.0 / total).as("share of items where the answer is the longest option ('" + language + "')")
                    .isBetween(10.0, 40.0);
        }
    }

    @Test
    void shouldSpreadItemDifficultyWithinEachLevelAndUseOnlyCatalogueTags() throws Exception {
        for (int level = 1; level <= 5; level++) {
            Integer distinct = jdbc.queryForObject(
                    "select count(distinct difficulty_b) from adaptive_questions where class_test = true and difficulty_level = ?",
                    Integer.class, level);
            assertThat(distinct).as("distinct difficulty_b at level " + level).isGreaterThanOrEqualTo(3);
        }
        Set<String> catalogue = new HashSet<>();
        Matcher found = Pattern.compile("`([A-Z][A-Z0-9_]+)`").matcher(Files.readString(Path.of("docs/misconceptions.md")));
        while (found.find()) catalogue.add(found.group(1));
        for (Map<String, Object> row : jdbc.queryForList("""
                select id, error_tag_0, error_tag_1, error_tag_2, error_tag_3 from adaptive_questions where class_test = true
                """)) {
            for (int option = 0; option < 4; option++) {
                Object tag = row.get("error_tag_" + option);
                if (tag != null) assertThat(catalogue).as(row.get("id") + " tag " + tag).contains(tag.toString());
            }
        }
    }

    @Test
    void shouldKeepTheDiagnosticBankUntouchedAndClassItemsOutOfIt() {
        assertThat(jdbc.queryForObject(
                "select count(*) from adaptive_questions where is_diagnostic = true and class_test = true",
                Integer.class)).isZero();
        assertThat(jdbc.queryForObject(
                "select count(*) from adaptive_questions where class_test = false and lab_class is not null",
                Integer.class)).isZero();
        assertThat(jdbc.queryForObject(
                "select count(*) from adaptive_questions where class_test = false", Integer.class))
                .isGreaterThanOrEqualTo(96);
    }
}
