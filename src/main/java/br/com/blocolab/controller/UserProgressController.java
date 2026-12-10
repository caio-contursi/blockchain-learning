package br.com.blocolab.controller;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.UserProgressService;
import br.com.blocolab.service.UserProgressService.Progress;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/progress")
public class UserProgressController {
    private final UserProgressService progress;

    public UserProgressController(UserProgressService progress) {
        this.progress = progress;
    }

    @GetMapping
    public ResponseEntity<Progress> get(@RequestAttribute AppUserEntity authenticatedUser) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(progress.get(authenticatedUser.getId()));
    }

    @PostMapping("/merge")
    public ResponseEntity<Progress> merge(@RequestAttribute AppUserEntity authenticatedUser, @RequestBody Progress request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(progress.merge(authenticatedUser.getId(), request));
    }
}
