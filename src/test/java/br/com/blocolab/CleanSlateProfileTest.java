package br.com.blocolab;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

class CleanSlateProfileTest {
    @TempDir Path directory;

    @Test
    void refusesWithoutConfirmationAndWipesOnlyLearnersWhenConfirmed() throws Exception {
        String database = "jdbc:h2:file:" + directory.resolve("classroom").toString().replace('\\', '/')
                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH";
        Flyway.configure().dataSource(database, "sa", "").load().migrate();
        var jdbc = new JdbcTemplate(new DriverManagerDataSource(database, "sa", ""));
        createAccount(jdbc, "teacher");
        createAccount(jdbc, "student");
        long questions = jdbc.queryForObject("select count(*) from adaptive_questions", Long.class);

        run(database, false);
        assertThat(nicknames(jdbc)).containsExactly("student", "teacher");
        assertThat(jdbc.queryForObject("select count(*) from class_completions", Long.class)).isEqualTo(2);

        run(database, true);
        assertThat(nicknames(jdbc)).containsExactly("teacher");
        assertThat(jdbc.queryForObject("select count(*) from class_completions", Long.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from adaptive_questions", Long.class)).isEqualTo(questions);
    }

    private static void createAccount(JdbcTemplate jdbc, String nickname) {
        UUID session = UUID.randomUUID();
        UUID account = UUID.randomUUID();
        jdbc.update("insert into learner_sessions (id) values (?)", session);
        jdbc.update("""
                insert into app_users (id, learner_session_id, nickname, nickname_lower, created_at)
                values (?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, account, session, nickname, nickname);
        jdbc.update("insert into class_completions (user_id, lab_class) values (?, 'hash')", account);
    }

    private static List<String> nicknames(JdbcTemplate jdbc) {
        return jdbc.queryForList("select nickname from app_users order by nickname", String.class);
    }

    private void run(String database, boolean confirm) throws Exception {
        String java = ProcessHandle.current().info().command().orElseThrow();
        String classpath = System.getProperty("surefire.test.class.path", System.getProperty("java.class.path"));
        var command = new ArrayList<>(List.of(java, "-Xmx256m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1",
                "-cp", classpath, BlocoLabApplication.class.getName(),
                "--spring.profiles.active=test,clean-slate", "--spring.datasource.url=" + database,
                "--blocolab.jwt.secret=" + JwtServiceTest.TEST_SECRET, "--BLOCKLAB_ADMIN_NICKNAMES=teacher",
                "--GEMINI_API_KEY="));
        if (confirm) command.add("--confirm");
        Path log = directory.resolve(confirm ? "confirmed.log" : "refused.log");
        Process child = new ProcessBuilder(command).redirectErrorStream(true).redirectOutput(log.toFile()).start();
        try {
            assertThat(child.waitFor(45, TimeUnit.SECONDS)).as("clean-slate subprocess finished").isTrue();
            assertThat(child.exitValue()).withFailMessage("clean-slate output:%n%s", Files.readString(log))
                    .isEqualTo(confirm ? 0 : 2);
        } finally {
            if (child.isAlive()) child.destroyForcibly();
        }
    }
}
