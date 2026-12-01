package br.com.blocolab.controller;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Set;

@RestController
public class PrivacyController {
    private static final Set<String> EVENTS = Set.of("onboarding_completed", "lesson_1_completed", "lab_opened");

    private final JdbcTemplate jdbc;
    private final PrivacyContact contact;

    public PrivacyController(JdbcTemplate jdbc, @Value("${blocolab.privacy.controller}") String controller,
                             @Value("${blocolab.privacy.email}") String email) {
        this.jdbc = jdbc;
        String aiKey = System.getenv("GEMINI_API_KEY");
        this.contact = new PrivacyContact(controller.strip(), email.strip(), aiKey != null && !aiKey.isBlank());
    }

    @GetMapping("/api/privacy/contact")
    public PrivacyContact contact() {
        return contact;
    }

    @PostMapping("/api/analytics/events")
    public ResponseEntity<Void> count(@RequestBody AnonymousEvent event) {
        if (event.event() == null || !EVENTS.contains(event.event())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        jdbc.update("update anonymous_event_counts set event_count = event_count + 1 where event_name = ?", event.event());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    public record PrivacyContact(String controller, String email, boolean externalAiEnabled) {}
    public record AnonymousEvent(String event) {}
}
