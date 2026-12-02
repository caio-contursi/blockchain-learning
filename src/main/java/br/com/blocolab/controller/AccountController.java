package br.com.blocolab.controller;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.AccountService;
import br.com.blocolab.service.AuthService;
import br.com.blocolab.service.AuthService.FieldError;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/account")
public class AccountController {
    private final AccountService accounts;
    private final AuthService auth;

    public AccountController(AccountService accounts, AuthService auth) {
        this.accounts = accounts;
        this.auth = auth;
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

    @PatchMapping("/profile")
    public ResponseEntity<?> updateProfile(@RequestAttribute AppUserEntity authenticatedUser,
                                          @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization,
                                          @RequestBody ProfileRequest request) {
        try {
            var result = auth.updateProfile(authenticatedUser.getId(), authorization, request.fullName(), request.nickname());
            return result.error() == null
                    ? ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result.user())
                    : ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(result.error());
        } catch (DuplicateKeyException exception) {
            return ResponseEntity.status(HttpStatus.CONFLICT).cacheControl(CacheControl.noStore())
                    .body(new FieldError("nickname", List.of("nickname.taken")));
        }
    }

    @PostMapping("/password")
    public ResponseEntity<?> changePassword(@RequestAttribute AppUserEntity authenticatedUser,
                                           @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization,
                                           @RequestBody ChangePasswordRequest request) {
        var error = auth.changePassword(authenticatedUser.getId(), authorization, request.currentPassword(), request.newPassword());
        if (error.isPresent()) {
            return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(error.get());
        }
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    public record AccountSettings(Boolean notificationOptIn) {}
    public record ProfileRequest(String fullName, String nickname) {}
    public record ChangePasswordRequest(String currentPassword, String newPassword) {}
}
