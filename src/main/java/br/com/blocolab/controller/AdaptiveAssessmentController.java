package br.com.blocolab.controller;

import br.com.blocolab.service.AccountService;
import br.com.blocolab.service.AdaptiveAiAssessmentService;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AdaptiveDashboardResponse;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AssessmentRunDto;
import br.com.blocolab.service.AdaptiveAiAssessmentService.StartAssessmentRequest;
import br.com.blocolab.service.AdaptiveAiAssessmentService.SubmitAssessmentItemRequest;
import br.com.blocolab.service.AdaptiveAiAssessmentService.SubmitItemResponse;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/assessments")
@Transactional
public class AdaptiveAssessmentController {

    private final AdaptiveAiAssessmentService assessmentService;
    private final AccountService accounts;

    public AdaptiveAssessmentController(AdaptiveAiAssessmentService assessmentService, AccountService accounts) {
        this.assessmentService = assessmentService;
        this.accounts = accounts;
    }

    @GetMapping("/sessions/{sessionId}/dashboard")
    public AdaptiveDashboardResponse getDashboard(@PathVariable UUID sessionId) {
        return assessmentService.getDashboard(accounts.lockLearningSession(sessionId));
    }

    @PostMapping("/sessions/{sessionId}/lab-missions/{missionId}")
    public AdaptiveDashboardResponse completeLabMission(
            @PathVariable UUID sessionId,
            @PathVariable String missionId
    ) {
        return assessmentService.completeLabMission(accounts.lockLearningSession(sessionId), missionId);
    }

    @PostMapping("/sessions/{sessionId}/start")
    public AssessmentRunDto startAssessment(
            @PathVariable UUID sessionId,
            @RequestBody(required = false) StartAssessmentRequest request
    ) {
        return assessmentService.startOrResumeAssessment(accounts.lockLearningSession(sessionId), request);
    }

    @PostMapping("/sessions/{sessionId}/runs/{runId}/answer")
    public SubmitItemResponse submitAnswer(
            @PathVariable UUID sessionId,
            @PathVariable UUID runId,
            @RequestBody SubmitAssessmentItemRequest request
    ) {
        return assessmentService.submitAssessmentItem(accounts.lockLearningSession(sessionId), runId, request);
    }
}
