package br.com.blocolab.controller;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.dto.ApiDtos.ChallengeAttemptRequest;
import br.com.blocolab.dto.ApiDtos.CurriculumResponse;
import br.com.blocolab.dto.ApiDtos.PerceptionSubmitRequest;
import br.com.blocolab.dto.ApiDtos.QuizAnswerRequest;
import br.com.blocolab.dto.ApiDtos.SessionStateResponse;
import br.com.blocolab.service.LearningSessionService;
import br.com.blocolab.service.AccountService;
import jakarta.validation.Valid;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
@Transactional
public class LearningController {

    private final LearningSessionService learningSessionService;
    private final AccountService accounts;

    public LearningController(LearningSessionService learningSessionService, AccountService accounts) {
        this.learningSessionService = learningSessionService;
        this.accounts = accounts;
    }

    @GetMapping("/status")
    public Map<String, String> status() {
        return Map.of(
                "service", "BlockLab",
                "runtime", "Java " + Runtime.version(),
                "database", "PostgreSQL",
                "status", "UP"
        );
    }

    @GetMapping("/curriculum")
    public CurriculumResponse getCurriculum() {
        return learningSessionService.getCurriculum();
    }

    @PostMapping("/sessions")
    public SessionStateResponse createSession(@RequestAttribute AppUserEntity authenticatedUser) {
        return getSession(authenticatedUser.getLearnerSessionId());
    }

    @GetMapping("/sessions/{sessionId}")
    public SessionStateResponse getSession(@PathVariable UUID sessionId) {
        return learningSessionService.getOrCreateSession(accounts.lockLearningSession(sessionId));
    }

    @PostMapping("/sessions/{sessionId}/answers")
    public SessionStateResponse submitQuizAnswer(
            @PathVariable UUID sessionId,
            @Valid @RequestBody QuizAnswerRequest request
    ) {
        return learningSessionService.recordQuizAnswer(accounts.lockLearningSession(sessionId), request);
    }

    @PostMapping("/sessions/{sessionId}/experiments/{conceptId}")
    public SessionStateResponse markExperimentCompleted(
            @PathVariable UUID sessionId,
            @PathVariable String conceptId
    ) {
        return learningSessionService.recordExperiment(accounts.lockLearningSession(sessionId), conceptId);
    }

    @PostMapping("/sessions/{sessionId}/attempts")
    public SessionStateResponse submitChallengeAttempt(
            @PathVariable UUID sessionId,
            @Valid @RequestBody ChallengeAttemptRequest request
    ) {
        return learningSessionService.recordChallengeAttempt(accounts.lockLearningSession(sessionId), request);
    }

    @PostMapping("/sessions/{sessionId}/perception")
    public SessionStateResponse submitPerception(
            @PathVariable UUID sessionId,
            @Valid @RequestBody PerceptionSubmitRequest request
    ) {
        return learningSessionService.recordPerception(accounts.lockLearningSession(sessionId), request);
    }

    @DeleteMapping("/sessions/{sessionId}")
    public SessionStateResponse resetSession(@PathVariable UUID sessionId) {
        return learningSessionService.resetSession(accounts.lockLearningSession(sessionId));
    }
}
