package br.com.blocolab.controller;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.AccountService;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/account")
public class AccountController {
    private final AccountService accounts;

    public AccountController(AccountService accounts) {
        this.accounts = accounts;
    }

    @GetMapping
    public ResponseEntity<AccountSettings> settings(@RequestAttribute AppUserEntity authenticatedUser) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new AccountSettings(accounts.notificationOptIn(authenticatedUser.getId())));
    }

    @PatchMapping("/settings")
    public ResponseEntity<AccountSettings> saveSettings(@RequestAttribute AppUserEntity authenticatedUser,
                                                        @RequestBody AccountSettings settings) {
        if (settings.notificationOptIn() == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        accounts.setNotificationOptIn(authenticatedUser.getId(), settings.notificationOptIn());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(settings);
    }

    @DeleteMapping
    public ResponseEntity<Void> delete(@RequestAttribute AppUserEntity authenticatedUser) {
        accounts.delete(authenticatedUser);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    public record AccountSettings(Boolean notificationOptIn) {}
}
