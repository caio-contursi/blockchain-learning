package br.com.blocolab.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class ItemRecalibrationJob {
    private static final int MINIMUM_SAMPLE = 30;
    private static final int MINIMUM_FOR_UNUSED_DISTRACTOR = 100;
    private static final String PENDING = """
            WITH pending AS (
                SELECT t.question_id, t.is_correct, t.selected_option, t.response_time_ms, t.theta_before,
                       CAST(FLOOR((GREATEST(-4.0, LEAST(4.0, t.theta_before)) + 4.0) * 4.0) AS INTEGER) AS theta_bucket
                  FROM assessment_item_telemetry t
                 WHERE NOT t.calibration_counted
            )
            SELECT p.question_id, q.correct_index, q.guessing_c, q.difficulty_level, p.theta_bucket,
                   COUNT(*) AS responses, SUM(CASE WHEN p.is_correct THEN 1 ELSE 0 END) AS correct,
                   SUM(CASE WHEN p.selected_option = 0 THEN 1 ELSE 0 END) AS pick_0,
                   SUM(CASE WHEN p.selected_option = 1 THEN 1 ELSE 0 END) AS pick_1,
                   SUM(CASE WHEN p.selected_option = 2 THEN 1 ELSE 0 END) AS pick_2,
                   SUM(CASE WHEN p.selected_option = 3 THEN 1 ELSE 0 END) AS pick_3,
                   SUM(p.response_time_ms) AS time_sum,
                   SUM(p.theta_before) AS theta_sum,
                   SUM(p.theta_before * p.theta_before) AS theta_square_sum,
                   SUM(CASE WHEN p.is_correct THEN p.theta_before ELSE 0.0 END) AS correct_theta_sum
              FROM pending p JOIN adaptive_questions q ON q.id = p.question_id
             GROUP BY p.question_id, q.correct_index, q.guessing_c, q.difficulty_level, p.theta_bucket
            """;

    private final JdbcTemplate jdbc;

    public ItemRecalibrationJob(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Scheduled(cron = "${blocolab.calibration.cron:0 30 3 * * *}", zone = "America/Sao_Paulo")
    @Transactional(isolation = Isolation.REPEATABLE_READ)
    public void recalibrate() {
        var pending = jdbc.query(PENDING, (row, index) -> new Delta(
                new Item(row.getString("question_id"), row.getInt("correct_index"),
                        row.getDouble("guessing_c"), row.getInt("difficulty_level")),
                row.getInt("theta_bucket"), totals(row, row.getDouble("time_sum")), bin(row)));
        pending.stream().collect(Collectors.groupingBy(Delta::item))
                .forEach(this::applyItem);
        // The repeatable-read snapshot excludes new submissions from both queries.
        // The marker lives on the original response and disappears with account deletion.
        jdbc.update("UPDATE assessment_item_telemetry SET calibration_counted = TRUE WHERE NOT calibration_counted");
    }

    private void applyItem(Item item, List<Delta> deltas) {
        String id = item.id();
        Totals total = jdbc.query("SELECT * FROM item_statistics WHERE question_id = ?",
                        (row, index) -> totals(row, row.getDouble("avg_response_ms") * row.getLong("responses")), id)
                .stream().findFirst().orElse(Totals.EMPTY);
        for (Delta delta : deltas) {
            addBin(id, delta.bucket(), delta.bin());
            total = total.plus(delta.totals());
        }
        List<ItemCalibration.Bin> bins = jdbc.query("""
                SELECT responses, correct, theta_sum, theta_square_sum, correct_theta_sum
                  FROM item_calibration_bins WHERE question_id = ? ORDER BY theta_bucket
                """, (row, index) -> bin(row), id);
        Double correlation = ItemCalibration.pointBiserial(bins);
        saveTotals(id, total, correlation);
        long modeledResponses = bins.stream().mapToLong(ItemCalibration.Bin::responses).sum();
        if (modeledResponses < MINIMUM_SAMPLE) return;

        var fit = ItemCalibration.fit(bins, item.guessing(), item.level());
        boolean flag = correlation != null && correlation < 0.15;
        long[] picks = {total.pick0(), total.pick1(), total.pick2(), total.pick3()};
        for (int i = 0; i < picks.length; i++) {
            if (i == item.correctIndex()) continue;
            flag |= picks[i] > picks[item.correctIndex()]
                    || (total.responses() >= MINIMUM_FOR_UNUSED_DISTRACTOR && picks[i] == 0);
        }
        jdbc.update("""
                UPDATE adaptive_questions
                   SET discrimination_a = ?, difficulty_b = ?, calibrated_at = CURRENT_TIMESTAMP,
                       status = CASE WHEN status = 'ACTIVE' AND ? THEN 'FLAGGED' ELSE status END
                 WHERE id = ?
                """, fit.discrimination(), fit.difficulty(), flag, id);
    }

    private void addBin(String id, int bucket, ItemCalibration.Bin bin) {
        int changed = jdbc.update("""
                UPDATE item_calibration_bins
                   SET responses = responses + ?, correct = correct + ?,
                       theta_sum = theta_sum + ?, theta_square_sum = theta_square_sum + ?,
                       correct_theta_sum = correct_theta_sum + ?
                 WHERE question_id = ? AND theta_bucket = ?
                """, bin.responses(), bin.correct(), bin.thetaSum(), bin.thetaSquareSum(), bin.correctThetaSum(), id, bucket);
        if (changed == 0) {
            jdbc.update("""
                    INSERT INTO item_calibration_bins
                        (responses, correct, theta_sum, theta_square_sum, correct_theta_sum, question_id, theta_bucket)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """, bin.responses(), bin.correct(), bin.thetaSum(), bin.thetaSquareSum(), bin.correctThetaSum(), id, bucket);
        }
    }

    private void saveTotals(String id, Totals totals, Double correlation) {
        Object[] values = {totals.responses(), totals.correct(), totals.pick0(), totals.pick1(), totals.pick2(),
                totals.pick3(), totals.timeSum() / totals.responses(), correlation, id};
        int changed = jdbc.update("""
                UPDATE item_statistics
                   SET responses = ?, correct = ?, pick_0 = ?, pick_1 = ?, pick_2 = ?, pick_3 = ?,
                       avg_response_ms = ?, point_biserial = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE question_id = ?
                """, values);
        if (changed == 0) {
            jdbc.update("""
                    INSERT INTO item_statistics
                        (responses, correct, pick_0, pick_1, pick_2, pick_3, avg_response_ms, point_biserial, question_id)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, values);
        }
    }

    private static Totals totals(ResultSet row, double timeSum) throws SQLException {
        return new Totals(row.getLong("responses"), row.getLong("correct"), row.getLong("pick_0"),
                row.getLong("pick_1"), row.getLong("pick_2"), row.getLong("pick_3"), timeSum);
    }

    private static ItemCalibration.Bin bin(ResultSet row) throws SQLException {
        return new ItemCalibration.Bin(row.getLong("responses"), row.getLong("correct"), row.getDouble("theta_sum"),
                row.getDouble("theta_square_sum"), row.getDouble("correct_theta_sum"));
    }

    private record Item(String id, int correctIndex, double guessing, int level) {}

    private record Delta(Item item, int bucket, Totals totals, ItemCalibration.Bin bin) {}

    private record Totals(long responses, long correct, long pick0, long pick1, long pick2, long pick3, double timeSum) {
        private static final Totals EMPTY = new Totals(0, 0, 0, 0, 0, 0, 0.0);

        Totals plus(Totals other) {
            return new Totals(responses + other.responses, correct + other.correct, pick0 + other.pick0,
                    pick1 + other.pick1, pick2 + other.pick2, pick3 + other.pick3, timeSum + other.timeSum);
        }
    }
}
