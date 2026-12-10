package br.com.blocolab.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

/**
 * Wipes classroom test data: every account except the admin nicknames, their progress, diagnostic and
 * assessment runs, answers, sessions and activity log. The question bank, its calibration data and the
 * anonymous event counters are kept.
 */
@Service
public class CleanSlateService {
    private final JdbcTemplate jdbc;
    private final AdminAccess admin;

    public CleanSlateService(JdbcTemplate jdbc, AdminAccess admin) {
        this.jdbc = jdbc;
        this.admin = admin;
    }

    @Transactional
    public Result run() {
        // Staff accounts survive: env-listed Admins and stored Devs.
        Set<String> keep = new java.util.HashSet<>(admin.nicknames());
        keep.addAll(jdbc.queryForList("select nickname_lower from app_users where role = 'DEV'", String.class));
        return run(keep);
    }

    @Transactional
    public Result run(Set<String> keepNicknames) {
        String keep = keepNicknames.isEmpty() ? "select null where 1 = 0"
                : "select learner_session_id from app_users where nickname_lower in ("
                  + String.join(",", keepNicknames.stream().map(n -> "?").toList()) + ")";
        Object[] args = keepNicknames.toArray();

        int accounts = jdbc.queryForObject("select count(*) from app_users", Integer.class)
                - jdbc.queryForObject(keepNicknames.isEmpty() ? "select 0" : "select count(*) from app_users where nickname_lower in ("
                  + String.join(",", keepNicknames.stream().map(n -> "?").toList()) + ")", Integer.class, args);

        // Deleting a learner session cascades to its account, tokens, progress, runs, answers and mastery.
        int sessions = jdbc.update("delete from learner_sessions where id not in (" + keep + ")", args);
        int logs = jdbc.update(keepNicknames.isEmpty() ? "delete from activity_log"
                : "delete from activity_log where user_id is null or user_id not in "
                  + "(select id from app_users where nickname_lower in ("
                  + String.join(",", keepNicknames.stream().map(n -> "?").toList()) + "))", args);
        return new Result(accounts, sessions, logs);
    }

    public record Result(int accountsRemoved, int sessionsRemoved, int activityRowsRemoved) {}
}
