package br.com.blocolab.service;

import br.com.blocolab.repository.AppUserRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class UserProgressService {
    private static final int MAX_STREAK_DAYS = 36_600;
    private static final String DIAGNOSTIC_SCORE_ID = "diagnostic-v1";
    private static final int DIAGNOSTIC_QUESTION_COUNT = 8;
    private static final Pattern LESSON_ID = Pattern.compile("lesson-[1-9][0-9]{0,4}");
    private static final Set<String> LAB_IDS = Set.of("lab-hash", "lab-block", "lab-chain",
            "lab-distributed", "lab-tokens", "lab-coinbase");
    private static final Set<String> LEVELS = Set.of("beginner", "bitcoin", "buyer", "developer");
    private static final Set<String> GOALS = Set.of("news", "safety", "build", "career", "curious");
    private static final Set<String> TIMES = Set.of("5", "15", "30");
    private static final Set<String> STYLES = Set.of("video", "reading", "interactive", "quizzes");
    private static final Map<String, Integer> STATUS_RANK = Map.of("started", 1, "complete", 2);
    private static final Progress EMPTY = new Progress(null, Map.of(), Map.of(), new Streak(0, null, 0));

    private final AppUserRepository users;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public UserProgressService(AppUserRepository users, JdbcTemplate jdbc, ObjectMapper json) {
        this.users = users;
        this.jdbc = jdbc;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public Progress get(UUID userId) {
        return jdbc.query("select * from user_progress where user_id = ?", this::readProgress, userId)
                .stream().findFirst().orElse(EMPTY);
    }

    @Transactional
    public Progress merge(UUID userId, Progress incoming) {
        validate(incoming);
        // Serialize merges for each account, including its first progress write.
        users.findLockedById(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        Progress previous = get(userId);
        Map<String, String> lessons = new HashMap<>(previous.lessons());
        if (incoming.lessons() != null) {
            incoming.lessons().forEach((id, value) -> lessons.merge(id, value,
                    (oldStatus, newStatus) -> STATUS_RANK.get(oldStatus) >= STATUS_RANK.get(newStatus) ? oldStatus : newStatus));
        }
        Map<String, Score> scores = new HashMap<>(previous.quizScores());
        if (incoming.quizScores() != null) {
            incoming.quizScores().forEach((id, value) -> scores.merge(id, value, UserProgressService::betterScore));
        }
        Streak streak = mergeStreak(previous.streak(), incoming.streak());
        Onboarding onboarding = incoming.onboarding() == null ? previous.onboarding() : incoming.onboarding();
        Progress merged = new Progress(onboarding, lessons, scores, streak);

        String lessonsJson = encode(lessons);
        String scoresJson = encode(scores);
        String onboardingJson = onboarding == null ? null : encode(onboarding);
        int updated = jdbc.update("""
                update user_progress set lesson_status = ?, quiz_scores = ?, onboarding_answers = ?,
                    streak_days = ?, streak_last_date = ?, longest_streak_days = ?
                where user_id = ?
                """, lessonsJson, scoresJson, onboardingJson, streak.days(), parseDate(streak.lastDate()),
                streak.longestDays(), userId);
        if (updated == 0) {
            jdbc.update("""
                    insert into user_progress (user_id, lesson_status, quiz_scores, onboarding_answers,
                        streak_days, streak_last_date, longest_streak_days)
                    values (?, ?, ?, ?, ?, ?, ?)
                    """, userId, lessonsJson, scoresJson, onboardingJson, streak.days(), parseDate(streak.lastDate()),
                    streak.longestDays());
        }
        return merged;
    }

    private Progress readProgress(ResultSet rs, int row) throws SQLException {
        LocalDate lastDate = rs.getObject("streak_last_date", LocalDate.class);
        return new Progress(
                decode(rs.getString("onboarding_answers"), new TypeReference<Onboarding>() {}),
                decode(rs.getString("lesson_status"), new TypeReference<Map<String, String>>() {}),
                decode(rs.getString("quiz_scores"), new TypeReference<Map<String, Score>>() {}),
                new Streak(rs.getInt("streak_days"), lastDate == null ? null : lastDate.toString(),
                        rs.getInt("longest_streak_days")));
    }

    private static Score betterScore(Score first, Score second) {
        return first.correct() * second.total() >= second.correct() * first.total() ? first : second;
    }

    private static Streak mergeStreak(Streak previous, Streak incoming) {
        if (incoming == null || incoming.lastDate() == null) return previous;
        LocalDate previousDate = parseDate(previous.lastDate());
        LocalDate incomingDate = parseDate(incoming.lastDate());
        boolean incomingIsLatest = previousDate == null || incomingDate.isAfter(previousDate)
                || (incomingDate.equals(previousDate) && incoming.days() > previous.days());
        LocalDate latestDate = incomingIsLatest ? incomingDate : previousDate;
        int days = incomingIsLatest ? incoming.days() : previous.days();
        if (previousDate != null && previous.days() > 0 && incoming.days() > 0) {
            LocalDate previousStart = previousDate.minusDays(previous.days() - 1L);
            LocalDate incomingStart = incomingDate.minusDays(incoming.days() - 1L);
            if (!incomingStart.isAfter(previousDate.plusDays(1)) && !previousStart.isAfter(incomingDate.plusDays(1))) {
                LocalDate earliestStart = previousStart.isBefore(incomingStart) ? previousStart : incomingStart;
                days = (int) Math.min(MAX_STREAK_DAYS, ChronoUnit.DAYS.between(earliestStart, latestDate) + 1);
            }
        }
        int longest = Math.max(days, Math.max(Math.max(previous.days(), previous.longestDays()),
                Math.max(incoming.days(), incoming.longestDays())));
        return new Streak(days, latestDate.toString(), longest);
    }

    private static void validate(Progress progress) {
        if (progress == null) throw invalid();
        Onboarding answers = progress.onboarding();
        if (answers != null && (!isOneOf(LEVELS, answers.level()) || !isOneOf(GOALS, answers.goal())
                || !isOneOf(TIMES, answers.time()) || (answers.style() != null && !STYLES.contains(answers.style())))) {
            throw invalid();
        }
        validateLessons(progress.lessons());
        validateScores(progress.quizScores());
        Streak streak = progress.streak();
        if (streak != null && (streak.days() < 0 || streak.days() > MAX_STREAK_DAYS || streak.longestDays() < 0
                || streak.longestDays() > MAX_STREAK_DAYS || (streak.days() > 0 && streak.lastDate() == null))) {
            throw invalid();
        }
        if (streak != null && streak.lastDate() != null) {
            LocalDate date = parseDate(streak.lastDate());
            if (date.getYear() < 2000 || date.getYear() > 9999) throw invalid();
        }
    }

    private static void validateLessons(Map<String, String> lessons) {
        if (lessons == null) return;
        if (lessons.size() > 100) throw invalid();
        lessons.forEach((id, status) -> {
            if ((!LAB_IDS.contains(id) && !LESSON_ID.matcher(id).matches()) || status == null
                    || !STATUS_RANK.containsKey(status)) throw invalid();
        });
    }

    private static void validateScores(Map<String, Score> scores) {
        if (scores == null) return;
        if (scores.size() > 100) throw invalid();
        scores.forEach((id, score) -> {
            boolean diagnostic = DIAGNOSTIC_SCORE_ID.equals(id);
            if ((!diagnostic && !LESSON_ID.matcher(id).matches()) || score == null || score.correct() < 0
                    || score.total() < 1 || score.total() > 1_000 || score.correct() > score.total()) throw invalid();
            if (diagnostic && score.total() != DIAGNOSTIC_QUESTION_COUNT) throw invalid();
        });
    }

    private static boolean isOneOf(Set<String> options, String value) {
        return value != null && options.contains(value);
    }

    private static LocalDate parseDate(String value) {
        if (value == null) return null;
        // The original guest store used unpadded month and day numbers.
        if (!value.matches("\\d{4}-\\d{1,2}-\\d{1,2}")) throw invalid();
        String[] parts = value.split("-");
        try {
            return LocalDate.of(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]), Integer.parseInt(parts[2]));
        } catch (DateTimeException e) {
            throw invalid();
        }
    }

    private String encode(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private <T> T decode(String value, TypeReference<T> type) {
        if (value == null) return null;
        try {
            return json.readValue(value, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid learning progress.");
    }

    public record Progress(Onboarding onboarding, Map<String, String> lessons, Map<String, Score> quizScores, Streak streak) {}
    public record Onboarding(String level, String goal, String time, String style) {}
    public record Score(int correct, int total) {}
    public record Streak(int days, String lastDate, int longestDays) {}
}
