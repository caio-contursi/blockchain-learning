package br.com.blocolab.service;

import org.springframework.context.annotation.Fallback;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static br.com.blocolab.service.ClassProgressReportService.CLASSES;

@Service
@Fallback
public class ClassCompletionService implements ClassProgress {
    private final JdbcTemplate jdbc;
    private final ActivityLogService activity;
    private final AdminAccess admin;

    public ClassCompletionService(JdbcTemplate jdbc, ActivityLogService activity, AdminAccess admin) {
        this.jdbc = jdbc;
        this.activity = activity;
        this.admin = admin;
    }

    @Transactional(readOnly = true)
    public List<String> finishedClasses(UUID userId) {
        return jdbc.queryForList("""
                select lab_class from class_completions where user_id = ?
                order by finished_at desc, lab_class
                """, String.class, userId);
    }

    @Transactional
    public void finish(UUID userId, String labClass) {
        if (!CLASSES.contains(labClass)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        int inserted = jdbc.update("""
                insert into class_completions (user_id, lab_class) values (?, ?)
                on conflict do nothing
                """, userId, labClass);
        if (inserted == 1) {
            activity.record("LAB_CLASS_FINISHED", userId, "labClass", labClass, Map.of());
        }
    }

    @Override
    public boolean isFinished(UUID userId, String labClass) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from class_completions where user_id = ? and lab_class = ?)
                """, Boolean.class, userId, labClass));
    }

    @Override
    public Map<String, Long> finishedLearnersByClass() {
        Map<String, Long> counts = new HashMap<>();
        var adminNicknames = admin.nicknames();
        String filter = "where u.role <> 'DEV'" + (adminNicknames.isEmpty() ? "" : " and u.nickname_lower not in (:admins)");
        var parameters = adminNicknames.isEmpty() ? Map.<String, Object>of() : Map.<String, Object>of("admins", adminNicknames);
        new NamedParameterJdbcTemplate(jdbc).query("""
                select c.lab_class, count(*) from class_completions c
                join app_users u on u.id = c.user_id
                """ + filter + " group by c.lab_class", parameters, rows -> {
            counts.put(rows.getString(1), rows.getLong(2));
        });
        return Map.copyOf(counts);
    }
}
