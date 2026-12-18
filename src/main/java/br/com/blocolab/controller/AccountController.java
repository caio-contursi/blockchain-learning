package br.com.blocolab.controller;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.AccountService;
import br.com.blocolab.service.AuthService;
import br.com.blocolab.service.AuthService.FieldError;
import br.com.blocolab.service.ProfilePhotoService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;

@RestController
@RequestMapping("/api/account")
public class AccountController {
    private final AccountService accounts;
    private final AuthService auth;
    private final ProfilePhotoService photos;

    public AccountController(AccountService accounts, AuthService auth, ProfilePhotoService photos) {
        this.photos = photos;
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

    @PatchMapping("/email")
    public ResponseEntity<?> changeEmail(@RequestAttribute AppUserEntity authenticatedUser,
                                         @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization,
                                         @RequestBody ChangeEmailRequest request) {
        try {
            var result = auth.changeEmail(authenticatedUser.getId(), authorization, request.currentPassword(), request.email());
            return result.error() == null
                    ? ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result.user())
                    : ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(result.error());
        } catch (DuplicateKeyException exception) {
            return ResponseEntity.status(HttpStatus.CONFLICT).cacheControl(CacheControl.noStore())
                    .body(new FieldError("email", List.of("email.taken")));
        }
    }

    /** The owner's photo only: there is no user id in the path. */
    @GetMapping("/photo")
    public ResponseEntity<byte[]> photo(@RequestAttribute AppUserEntity authenticatedUser) {
        return photos.find(authenticatedUser.getId())
                .map(photo -> ResponseEntity.ok().cacheControl(CacheControl.noStore())
                        .header("X-Content-Type-Options", "nosniff")
                        .contentType(MediaType.parseMediaType(photo.contentType())).body(photo.data()))
                .orElseGet(() -> ResponseEntity.notFound().cacheControl(CacheControl.noStore()).build());
    }

    /** The raw image is the request body; at most {@link ProfilePhotoService#MAX_BYTES} are read. */
    @PutMapping(value = "/photo", consumes = MediaType.ALL_VALUE)
    public ResponseEntity<?> savePhoto(@RequestAttribute AppUserEntity authenticatedUser, HttpServletRequest request)
            throws IOException {
        if (request.getContentLengthLong() > ProfilePhotoService.MAX_BYTES) return photoError("photo.tooLarge");
        byte[] data;
        try (InputStream body = request.getInputStream()) {
            data = body.readNBytes(ProfilePhotoService.MAX_BYTES + 1);
        }
        var error = photos.save(authenticatedUser.getId(), data);
        return error.isPresent() ? photoError(error.get()) : ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @DeleteMapping("/photo")
    public ResponseEntity<Void> deletePhoto(@RequestAttribute AppUserEntity authenticatedUser) {
        photos.delete(authenticatedUser.getId());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    private static ResponseEntity<FieldError> photoError(String code) {
        HttpStatus status = "photo.tooLarge".equals(code) ? HttpStatus.PAYLOAD_TOO_LARGE : HttpStatus.BAD_REQUEST;
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(new FieldError("photo", List.of(code)));
    }

    public record AccountSettings(Boolean notificationOptIn) {}
    public record ChangeEmailRequest(String currentPassword, String email) {}
    public record ProfileRequest(String fullName, String nickname) {}
    public record ChangePasswordRequest(String currentPassword, String newPassword) {}
}
