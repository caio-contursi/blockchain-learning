package br.com.blocolab.controller;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.ActivityLogService;
import br.com.blocolab.service.ActivityLogService.ActivityPage;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ActivityLogController {
    private final ActivityLogService activity;

    public ActivityLogController(ActivityLogService activity) {
        this.activity = activity;
    }

    @GetMapping("/api/account/activity")
    public ResponseEntity<ActivityPage> recent(@AuthenticationPrincipal AppUserEntity owner,
                                               @RequestParam(defaultValue = "0") int page,
                                               @RequestParam(defaultValue = "50") int limit) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(activity.recent(owner.getId(), page, limit));
    }
}
