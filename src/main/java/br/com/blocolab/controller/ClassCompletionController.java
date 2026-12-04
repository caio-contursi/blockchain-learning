package br.com.blocolab.controller;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.ClassCompletionService;
import br.com.blocolab.service.FirstDiagnosticAccess;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/lab-classes")
public class ClassCompletionController {
    private final ClassCompletionService completions;
    private final FirstDiagnosticAccess diagnosticAccess;

    public ClassCompletionController(ClassCompletionService completions, FirstDiagnosticAccess diagnosticAccess) {
        this.completions = completions;
        this.diagnosticAccess = diagnosticAccess;
    }

    @GetMapping("/completed")
    public ResponseEntity<CompletionSummary> completed(@AuthenticationPrincipal AppUserEntity user) {
        diagnosticAccess.requireComplete(user);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new CompletionSummary(completions.finishedClasses(user.getId())));
    }

    @PutMapping("/{labClass}/completion")
    public ResponseEntity<Void> finish(@AuthenticationPrincipal AppUserEntity user, @PathVariable String labClass) {
        diagnosticAccess.requireComplete(user);
        completions.finish(user.getId(), labClass);
        return ResponseEntity.noContent().build();
    }

    public record CompletionSummary(List<String> finishedClasses) {}
}
