package br.com.blocolab.service;

import br.com.blocolab.domain.AppUserEntity;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Service
public class AccountService {
    private final JdbcTemplate jdbc;

    public AccountService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean notificationOptIn(UUID userId) {
        return jdbc.queryForList("select notification_opt_in from app_users where id = ?", Boolean.class, userId)
                .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    public void setNotificationOptIn(UUID userId, boolean enabled) {
        int updated = jdbc.update("update app_users set notification_opt_in = ? where id = ?", enabled, userId);
        if (updated != 1) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public UUID lockLearningSession(UUID sessionId) {
        return jdbc.queryForList("select id from learner_sessions where id = ? for update", UUID.class, sessionId)
                .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    @Transactional
    public void delete(AppUserEntity user) {
        // Use the same lock order as link verification. The session is the root of the learning data.
        jdbc.update("delete from magic_link_tokens where email = ?", user.getEmailLower());
        jdbc.update("delete from learner_sessions where id = ?", user.getLearnerSessionId());
    }
}
