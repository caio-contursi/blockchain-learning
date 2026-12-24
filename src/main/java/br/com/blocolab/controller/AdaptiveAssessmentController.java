package br.com.blocolab.controller;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.AccountService;
import br.com.blocolab.service.AdaptiveAiAssessmentService;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AdaptiveDashboardResponse;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AssessmentRunDto;
import br.com.blocolab.service.AdaptiveAiAssessmentService.StartAssessmentRequest;
import br.com.blocolab.service.AdaptiveAiAssessmentService.SubmitAssessmentItemRequest;
import br.com.blocolab.service.AdaptiveAiAssessmentService.SubmitItemResponse;
import br.com.blocolab.service.FirstDiagnosticService;
import br.com.blocolab.service.FirstDiagnosticAccess;
import br.com.blocolab.service.FirstDiagnosticService.Answer;
import br.com.blocolab.service.FirstDiagnosticService.DiagnosticReview;
import br.com.blocolab.service.FirstDiagnosticService.DiagnosticState;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api/assessments")
@Transactional
public class AdaptiveAssessmentController {

    private final AdaptiveAiAssessmentService assessmentService;
    private final AccountService accounts;
    private final FirstDiagnosticService firstDiagnostic;
    private final FirstDiagnosticAccess diagnosticAccess;

    public AdaptiveAssessmentController(AdaptiveAiAssessmentService assessmentService, AccountService accounts,
                                        FirstDiagnosticService firstDiagnostic, FirstDiagnosticAccess diagnosticAccess) {
        this.assessmentService = assessmentService;
        this.accounts = accounts;
        this.firstDiagnostic = firstDiagnostic;
        this.diagnosticAccess = diagnosticAccess;
    }

    @PostMapping("/first-diagnostic")
    public ResponseEntity<DiagnosticState> startFirstDiagnostic(
            @RequestAttribute("authenticatedUser") AppUserEntity user, Locale locale
    ) {
        return diagnosticResponse(firstDiagnostic.start(user.getLearnerSessionId(), locale));
    }

    @GetMapping("/first-diagnostic/current")
    public ResponseEntity<DiagnosticState> getFirstDiagnostic(
            @RequestAttribute("authenticatedUser") AppUserEntity user, Locale locale
    ) {
        return diagnosticResponse(firstDiagnostic.current(user.getLearnerSessionId(), locale));
    }

    /** The learner's own answer key, 404 until their run is completed. */
    @GetMapping("/first-diagnostic/review")
    public ResponseEntity<DiagnosticReview> reviewFirstDiagnostic(
            @RequestAttribute("authenticatedUser") AppUserEntity user, Locale locale
    ) {
        return diagnosticResponse(firstDiagnostic.review(user.getLearnerSessionId(), locale));
    }

    @PostMapping("/first-diagnostic/answer")
    public ResponseEntity<DiagnosticState> answerFirstDiagnostic(
            @RequestAttribute("authenticatedUser") AppUserEntity user, @Valid @RequestBody Answer answer, Locale locale
    ) {
        return diagnosticResponse(firstDiagnostic.answer(user.getLearnerSessionId(), answer, locale));
    }

    @GetMapping("/sessions/{sessionId}/dashboard")
    public AdaptiveDashboardResponse getDashboard(@PathVariable UUID sessionId) {
        diagnosticAccess.requireComplete(sessionId);
        return assessmentService.getDashboard(accounts.lockLearningSession(sessionId));
    }

    @PostMapping("/sessions/{sessionId}/lab-missions/{missionId}")
    public AdaptiveDashboardResponse completeLabMission(
            @PathVariable UUID sessionId,
            @PathVariable String missionId
    ) {
        diagnosticAccess.requireComplete(sessionId);
        return assessmentService.completeLabMission(accounts.lockLearningSession(sessionId), missionId);
    }

    @PostMapping("/sessions/{sessionId}/start")
    public AssessmentRunDto startAssessment(
            @PathVariable UUID sessionId,
            @RequestBody(required = false) StartAssessmentRequest request
    ) {
        diagnosticAccess.requireComplete(sessionId);
        return assessmentService.startOrResumeAssessment(accounts.lockLearningSession(sessionId), request);
    }

    @PostMapping("/sessions/{sessionId}/runs/{runId}/answer")
    public SubmitItemResponse submitAnswer(
            @PathVariable UUID sessionId,
            @PathVariable UUID runId,
            @RequestBody SubmitAssessmentItemRequest request
    ) {
        diagnosticAccess.requireComplete(sessionId);
        return assessmentService.submitAssessmentItem(accounts.lockLearningSession(sessionId), runId, request);
    }

    private <T> ResponseEntity<T> diagnosticResponse(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
