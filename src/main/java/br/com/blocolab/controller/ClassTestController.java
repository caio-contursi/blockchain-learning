package br.com.blocolab.controller;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.ClassTestService;
import br.com.blocolab.service.FirstDiagnosticAccess;
import br.com.blocolab.service.ClassTestService.ClassSummary;
import br.com.blocolab.service.ClassTestService.ClassTestState;
import br.com.blocolab.service.FirstDiagnosticService.Answer;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Locale;

/** The per-class adaptive tests. Every route needs a signed-in learner. */
@RestController
@RequestMapping("/api/class-tests")
public class ClassTestController {
    private final ClassTestService tests;
    private final FirstDiagnosticAccess diagnosticAccess;

    public ClassTestController(ClassTestService tests, FirstDiagnosticAccess diagnosticAccess) {
        this.tests = tests;
        this.diagnosticAccess = diagnosticAccess;
    }

    @GetMapping
    public ResponseEntity<List<ClassSummary>> summary(@RequestAttribute("authenticatedUser") AppUserEntity user) {
        diagnosticAccess.requireComplete(user);
        return noStore(tests.summary(user));
    }

    @PostMapping("/{labClass}")
    public ResponseEntity<ClassTestState> start(@RequestAttribute("authenticatedUser") AppUserEntity user,
                                                @PathVariable String labClass,
                                                @RequestParam(defaultValue = "false") boolean retake, Locale locale) {
        diagnosticAccess.requireComplete(user);
        return noStore(tests.start(user, labClass, retake, locale));
    }

    @GetMapping("/{labClass}/current")
    public ResponseEntity<ClassTestState> current(@RequestAttribute("authenticatedUser") AppUserEntity user,
                                                  @PathVariable String labClass, Locale locale) {
        diagnosticAccess.requireComplete(user);
        return noStore(tests.current(user, labClass, locale));
    }

    @PostMapping("/{labClass}/answer")
    public ResponseEntity<ClassTestState> answer(@RequestAttribute("authenticatedUser") AppUserEntity user,
                                                 @PathVariable String labClass, @Valid @RequestBody Answer answer,
                                                 Locale locale) {
        diagnosticAccess.requireComplete(user);
        return noStore(tests.answer(user, labClass, answer, locale));
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
