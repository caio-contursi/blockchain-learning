package br.com.blocolab.service;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.repository.AssessmentRunRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

/** Enforces the required first diagnostic before class completion, class tests and adaptive assessments. Lab progress and the simulators stay open (Goal 19). */
@Service
@Transactional(readOnly = true)
public class FirstDiagnosticAccess {
    public static final String REQUIRED_CODE = "FIRST_DIAGNOSTIC_REQUIRED";

    private static final String TYPE = "FIRST_DIAGNOSTIC";
    private static final String COMPLETED = "COMPLETED";

    private final AssessmentRunRepository runs;

    public FirstDiagnosticAccess(AssessmentRunRepository runs) {
        this.runs = runs;
    }

    public boolean isComplete(UUID sessionId) {
        return runs.findFirstBySessionIdAndAssessmentTypeOrderByCreatedAtDesc(sessionId, TYPE)
                .map(run -> COMPLETED.equals(run.getStatus()))
                .orElse(false);
    }

    public void requireComplete(AppUserEntity user) {
        requireComplete(user.getLearnerSessionId());
    }

    public void requireComplete(UUID sessionId) {
        if (!isComplete(sessionId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, REQUIRED_CODE);
        }
    }
}
