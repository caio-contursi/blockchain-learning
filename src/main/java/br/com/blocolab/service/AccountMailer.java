package br.com.blocolab.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionalEventListener;

import java.net.URI;

@Service
public class AccountMailer {
    private static final Logger LOGGER = LoggerFactory.getLogger(AccountMailer.class);
    private final JavaMailSender sender;
    private final ApplicationEventPublisher events;
    private final TaskExecutor executor;
    private final String publicUrl;
    private final String from;

    public AccountMailer(JavaMailSender sender, ApplicationEventPublisher events,
                         @Qualifier("applicationTaskExecutor") TaskExecutor executor,
                         @Value("${blocolab.auth.public-url}") String publicUrl,
                         @Value("${blocolab.auth.mail-from}") String from) {
        URI base = URI.create(publicUrl);
        if (!("https".equals(base.getScheme()) || "http".equals(base.getScheme())) || base.getHost() == null
                || base.getRawQuery() != null || base.getRawFragment() != null || base.getUserInfo() != null) {
            throw new IllegalArgumentException("PUBLIC_URL must be an HTTP(S) URL for BlockLab.");
        }
        this.sender = sender;
        this.events = events;
        this.executor = executor;
        this.publicUrl = publicUrl.endsWith("/") ? publicUrl : publicUrl + "/";
        this.from = from;
    }

    public void sendPasswordReset(String email, String token, boolean portuguese) {
        String link = publicUrl + "#redefinir-senha=" + token;
        SimpleMailMessage message = message(email,
                portuguese ? "Redefina sua senha no BlockLab" : "Reset your BlockLab password",
                portuguese
                        ? "Abra este link para escolher uma nova senha. Ele expira em 30 minutos e funciona uma única vez.\n\n"
                            + link + "\n\nSe você não solicitou a redefinição, ignore este e-mail."
                        : "Open this link to choose a new password. It expires in 30 minutes and works once.\n\n"
                            + link + "\n\nIf you didn’t request a reset, you can ignore this email.");
        events.publishEvent(new PendingAccountEmail(message));
    }

    @TransactionalEventListener
    public void dispatchAfterCommit(PendingAccountEmail event) {
        try {
            executor.execute(() -> {
                try {
                    sender.send(event.message());
                } catch (MailException exception) {
                    LOGGER.warn("Could not deliver an account email.");
                }
            });
        } catch (TaskRejectedException exception) {
            LOGGER.warn("Could not queue an account email.");
        }
    }

    private SimpleMailMessage message(String email, String subject, String text) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom("BlockLab <" + from + ">");
        message.setTo(email);
        message.setSubject(subject);
        message.setText(text);
        return message;
    }

    record PendingAccountEmail(SimpleMailMessage message) {}
}
