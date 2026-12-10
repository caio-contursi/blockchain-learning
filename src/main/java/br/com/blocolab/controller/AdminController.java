package br.com.blocolab.controller;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.AdminAccess;
import br.com.blocolab.service.AuthService;
import br.com.blocolab.service.ClassProgressReportService;
import br.com.blocolab.service.ClassProgressReportService.Report;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class AdminController {
    private final AdminAccess admin;
    private final ClassProgressReportService reports;
    private final AuthService auth;

    public AdminController(AdminAccess admin, ClassProgressReportService reports, AuthService auth) {
        this.admin = admin;
        this.reports = reports;
        this.auth = auth;
    }

    @GetMapping("/api/admin/class-progress")
    public ResponseEntity<Report> classProgress(@AuthenticationPrincipal AppUserEntity user) {
        admin.require(user);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(reports.report());
    }

    @PostMapping("/api/admin/devs")
    public ResponseEntity<?> createDev(@AuthenticationPrincipal AppUserEntity user,
                                       @RequestBody(required = false) AuthService.CreateDevRequest request) {
        var result = auth.createDev(user, request == null ? new AuthService.CreateDevRequest(null, null, null) : request);
        if (result.error() != null) {
            return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(result.error());
        }
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(result.account());
    }

    @PostMapping("/api/admin/users/{nickname}/password/reset")
    public ResponseEntity<Map<String, String>> resetPassword(@AuthenticationPrincipal AppUserEntity user,
                                                             @PathVariable String nickname) {
        String password = auth.adminResetPassword(user, nickname);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("temporaryPassword", password));
    }
}
