package br.com.blocolab.service;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Anonymous class-level numbers for the admin page. Learners appear by nickname only; admin accounts are excluded.
 * Class-test averages read finished assessment runs of type CLASS_TEST whose focus_concept holds the lab class id.
 */
@Service
public class ClassProgressReportService {
    public static final List<String> CLASSES =
            List.of("lesson1", "hash", "block", "chain", "distributed", "tokens", "coinbase");
    private static final int MAX_LEARNERS = 500;

    private final JdbcTemplate jdbc;
    private final AdminAccess admin;
    private final ObjectProvider<ClassProgress> classProgress;

    public ClassProgressReportService(JdbcTemplate jdbc, AdminAccess admin, ObjectProvider<ClassProgress> classProgress) {
        this.jdbc = jdbc;
        this.admin = admin;
        this.classProgress = classProgress;
    }

    @Transactional(readOnly = true)
    public Report report() {
        Set<String> admins = admin.nicknames();
        // Admins (env-listed) and Devs (stored role) are staff, not learners.
        String notAdmin = "u.role <> 'DEV'" + (admins.isEmpty() ? ""
                : " and u.nickname_lower not in (" + String.join(",", admins.stream().map(a -> "?").toList()) + ")");
        Object[] adminArgs = admins.toArray();

        long signUps = count("select count(*) from app_users u where " + notAdmin, adminArgs);
        long finishedDiagnostics = count("""
                select count(distinct u.id) from app_users u
                join assessment_runs r on r.session_id = u.learner_session_id
                where r.assessment_type = 'FIRST_DIAGNOSTIC' and r.status = 'COMPLETED' and
                """ + notAdmin, adminArgs);
        long loginsLast24h = count("""
                select count(*) from activity_log a join app_users u on u.id = a.user_id
                where a.action = 'AUTH_LOGIN' and a.occurred_at >= ? and
                """ + notAdmin, withFirst(java.sql.Timestamp.from(Instant.now().minusSeconds(86_400)), adminArgs));

        Map<String, Long> finishedClasses = new LinkedHashMap<>();
        Map<String, Long> provided = classProgress.getIfAvailable() == null
                ? Map.of() : classProgress.getIfAvailable().finishedLearnersByClass();
        for (String labClass : CLASSES) finishedClasses.put(labClass, provided.getOrDefault(labClass, 0L));

        Map<String, ClassTestStats> tests = new LinkedHashMap<>();
        for (String labClass : CLASSES) tests.put(labClass, new ClassTestStats(0, null));
        jdbc.query("""
                select r.focus_concept as lab_class, count(*) as finished, avg(r.score_percent) as average
                from assessment_runs r join app_users u on u.learner_session_id = r.session_id
                where r.assessment_type = 'CLASS_TEST' and r.status = 'COMPLETED' and r.focus_concept is not null and
                """ + notAdmin + " group by r.focus_concept", row -> {
            String labClass = row.getString("lab_class");
            if (tests.containsKey(labClass)) {
                tests.put(labClass, new ClassTestStats(row.getLong("finished"), row.getDouble("average")));
            }
        }, adminArgs);

        Map<String, List<QuestionStat>> questionStats = new LinkedHashMap<>();
        for (String labClass : CLASSES) questionStats.put(labClass, new ArrayList<>());
        jdbc.query("""
                select q.lab_class as lab_class, q.id as question_id, q.class_step as step, q.prompt as prompt,
                       count(*) as responses, sum(case when t.is_correct then 0 else 1 end) as wrong
                from assessment_item_telemetry t
                join assessment_runs r on r.id = t.run_id and r.assessment_type = 'CLASS_TEST'
                join adaptive_questions q on q.id = t.question_id
                join app_users u on u.learner_session_id = r.session_id
                where q.lab_class is not null and
                """ + notAdmin + " group by q.lab_class, q.id, q.class_step, q.prompt order by q.lab_class, q.id", row -> {
            List<QuestionStat> list = questionStats.get(row.getString("lab_class"));
            if (list == null) return;
            long responses = row.getLong("responses");
            long wrong = row.getLong("wrong");
            list.add(new QuestionStat(row.getString("question_id"), row.getString("step"), row.getString("prompt"),
                    responses, responses == 0 ? 0 : Math.round(100.0 * wrong / responses)));
        }, adminArgs);

        Map<String, Long> actions = new LinkedHashMap<>();
        jdbc.query("""
                select a.action as action, count(*) as total from activity_log a
                join app_users u on u.id = a.user_id where
                """ + notAdmin + " group by a.action order by count(*) desc, a.action", row -> {
            actions.put(row.getString("action"), row.getLong("total"));
        }, adminArgs);

        List<Learner> learners = new ArrayList<>();
        jdbc.query("""
                select u.nickname as nickname, u.created_at as created_at,
                       (select count(*) from assessment_runs r where r.session_id = u.learner_session_id
                          and r.assessment_type = 'FIRST_DIAGNOSTIC' and r.status = 'COMPLETED') as diagnostics
                from app_users u where
                """ + notAdmin + " order by u.created_at desc, u.nickname limit " + MAX_LEARNERS, row -> {
            var created = row.getTimestamp("created_at");
            learners.add(new Learner(row.getString("nickname"),
                    created == null ? null : created.toInstant(), row.getLong("diagnostics") > 0));
        }, adminArgs);

        return new Report(signUps, finishedDiagnostics, loginsLast24h, finishedClasses, tests, questionStats, actions, learners);
    }

    private long count(String sql, Object[] args) {
        Long value = jdbc.queryForObject(sql, Long.class, args);
        return value == null ? 0 : value;
    }

    private static Object[] withFirst(Object first, Object[] rest) {
        Object[] all = new Object[rest.length + 1];
        all[0] = first;
        System.arraycopy(rest, 0, all, 1, rest.length);
        return all;
    }

    public record Report(long signUps, long finishedDiagnostics, long loginsLast24h,
                         Map<String, Long> finishedClasses, Map<String, ClassTestStats> classTests,
                         Map<String, List<QuestionStat>> questionStats,
                         Map<String, Long> activityByAction, List<Learner> learners) {}

    public record ClassTestStats(long finished, Double averageScorePercent) {}

    /** Anonymous: how many answers a question got and the share that were wrong. */
    public record QuestionStat(String id, String step, String prompt, long responses, long wrongPercent) {}

    public record Learner(String nickname, Instant joinedAt, boolean diagnosticDone) {}
}
